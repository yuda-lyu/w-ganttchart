import assert from 'assert/strict'
import cp from 'child_process'
import { EventEmitter, once } from 'events'
import { mock } from 'node:test'
import wpw from 'w-playwright'
import WGanttchart from '../src/WGanttchart.mjs'
import closeBrowser, { getBrowserPid } from '../src/closeBrowser.mjs'
import { isPng, withFakeBrowser, makeFake, FAKE_PNG } from './tools/lib.mjs'
import { useCdnLocal } from './tools/cdnLocal.mjs'

// 測試用數據: 虛構之一般性內容
const inp = {
    axisStart: '2026-01-01',
    axisEnd: '2027-07-01',
    rows: [{ id: 'a', label: '需求訪談', start: '2026-01-01', end: '2026-04-01', cls: 'navy' }],
}

const never = () => new Promise(() => {})
const reject = async () => {
    throw new Error('close failed')
}

// 本檔所起之替身行程, 案末一律結束
let kids = []
function startKid() {
    let kid = cp.spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { windowsHide: true, stdio: 'ignore' })
    kids.push(kid)
    return kid
}
const isEnded = (kid) => kid.exitCode !== null || kid.signalCode !== null

// isSettled: pm 是否已有結果(讓出數輪事件迴圈, 不等待計時器)
async function isSettled(pm) {
    let done = false
    pm.then(() => {
        done = true
    })
    for (let i = 0; i < 5; i++) {
        await new Promise((resolve) => setImmediate(resolve))
    }
    return done
}

// 規格來源: sgud/rule/rulebook.md R-GANTT-PW-01 規則 6(關閉瀏覽器失敗或逾時不改變本次結果, 該瀏覽器另以共用函數結束)
describe('WGanttchart 關閉瀏覽器', function() {

    useCdnLocal()

    afterEach(function() {
        mock.timers.reset()
        mock.restoreAll()
        kids.forEach((kid) => kid.kill())
        kids = []
    })

    // 規格: 關閉失敗時, 成功者仍 resolve 圖, 失敗者仍為原錯誤
    it('關閉失敗時不改變本次之結果', async function() {
        let ok = await withFakeBrowser(makeFake({ close: reject }).browser, () => WGanttchart(inp))
        assert.ok(ok.ret === FAKE_PNG)
        let failWith = new Error('page failed')
        let fake = makeFake({ close: reject, failWith })
        await withFakeBrowser(fake.browser, () => assert.rejects(() => WGanttchart(inp), (err) => err === failWith))
        assert.deepEqual(fake.calls, ['pid', 'newPage', 'close']) // pid 須於開頁前(瀏覽器仍可回應時)取得
    })

    // 規格: 關閉失敗而瀏覽器仍連線者結束其行程; 已斷線者其行程已結束, pid 可能已配給他人, 不得結束
    it('關閉失敗時只在瀏覽器仍連線時結束其行程', async function() {
        let kid = startKid()
        let fake = makeFake({ close: reject, connected: true, pid: kid.pid })
        let pmExit = once(kid, 'exit')
        await withFakeBrowser(fake.browser, () => WGanttchart(inp))
        await pmExit

        let other = startKid()
        let spawn = mock.method(cp, 'spawn') // 只記錄, 仍照常執行; 結束行程須一段時間才生效, 故以有無起結束指令判定
        await withFakeBrowser(makeFake({ close: reject, connected: false, pid: other.pid }).browser, () => WGanttchart(inp))
        assert.equal(spawn.mock.callCount(), 0)
        assert.equal(isEnded(other), false)
    })

    // 規格: 關閉之上限為 10 秒, 逾時者結束其行程; 正常關閉者不結束任何行程
    it('關閉逾 10 秒時結束其行程並返回', async function() {
        let kid = startKid()
        let other = startKid()
        let pmExit = once(kid, 'exit')
        let spawn = mock.method(cp, 'spawn') // 同上案, 以有無起結束指令判定
        mock.timers.enable({ apis: ['setTimeout'] })
        let pm = closeBrowser(makeFake({ close: never, connected: true }).browser, kid.pid)
        mock.timers.tick(9999)
        assert.equal(await isSettled(pm), false)
        assert.equal(spawn.mock.callCount(), 0)
        mock.timers.tick(1)
        await pm
        await pmExit
        assert.equal(spawn.mock.callCount(), 1)

        await closeBrowser(makeFake({ connected: true }).browser, other.pid)
        assert.equal(spawn.mock.callCount(), 1)
        assert.equal(isEnded(other), false)
    })

    // 規格: 結束指令之上限為 5 秒; 無回應、失敗或無 pid 者亦返回而不拋錯
    it('結束不了瀏覽器時仍返回而不拋錯', async function() {
        await closeBrowser(makeFake({ close: reject, connected: true }).browser, null)

        // 結束指令無回應: 以不結束之假子行程代替, 不執行真指令
        let spawned = 0
        mock.method(cp, 'spawn', () => {
            spawned++
            return Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter(), kill: () => {} })
        })
        mock.timers.enable({ apis: ['setTimeout'] })
        let pm = closeBrowser(makeFake({ close: reject, connected: true }).browser, 12345)
        assert.equal(await isSettled(pm), false)
        assert.equal(spawned, 1)
        mock.timers.tick(4999)
        assert.equal(await isSettled(pm), false)
        mock.timers.tick(1)
        await pm
    })

    // 規格: 取 pid 之上限為 5 秒, 取不到者為 null 而不拋錯, 不影響產圖
    it('取不到瀏覽器之 pid 時為 null', async function() {
        assert.equal(await getBrowserPid(makeFake({ pid: 34567 }).browser), 34567)
        assert.equal(await getBrowserPid({ newBrowserCDPSession: reject }), null)
        assert.equal(await getBrowserPid({ newBrowserCDPSession: async () => ({ send: async () => ({ processInfo: [] }) }) }), null)
        mock.timers.enable({ apis: ['setTimeout'] })
        let pm = getBrowserPid({ newBrowserCDPSession: never })
        mock.timers.tick(4999)
        assert.equal(await isSettled(pm), false)
        mock.timers.tick(1)
        assert.equal(await pm, null)
    })

    // 規格: 同上; 接縫不用假瀏覽器: 真瀏覽器之關閉改為失敗, 圖仍產出且該瀏覽器之行程已結束
    it('真瀏覽器關閉失敗時仍產出圖, 且其行程已結束', async function() {
        let close = null
        let pid = null
        let restore = wpw.setBrowserTypeForTest({
            launch: async (o, next) => {
                let browser = await next()
                pid = await getBrowserPid(browser)
                close = browser.close.bind(browser)
                browser.close = reject
                return browser
            },
        })
        try {
            let buf = await WGanttchart(inp)
            assert.ok(isPng(buf), '非 PNG')
            assert.ok(Number.isInteger(pid) && pid > 0, '前提: 應取得瀏覽器之 pid')
            assert.throws(() => process.kill(pid, 0), (err) => err.code === 'ESRCH')
        }
        finally {
            restore()
            await close() // 斷言失敗時不留下瀏覽器; 已結束者立即返回
        }
    })

})
