import assert from 'assert/strict'
import vm from 'vm'
import WGanttchart from '../src/WGanttchart.mjs'
import buildHtml from '../src/buildHtml.mjs'
import { withFakeBrowser, makeFake, FAKE_PNG } from './tools/lib.mjs'
import { useCdnLocal } from './tools/cdnLocal.mjs'

// 測試用數據: 虛構之一般性內容; 每次取得新物件, 供各案改動
const getInp = () => ({
    axisStart: '2026-01-01',
    axisEnd: '2027-07-01',
    rows: [
        { id: 'a', label: '需求訪談', start: '2026-01-01', end: '2026-04-01', cls: 'navy' },
        { id: 'b', label: '系統開發', start: '2026-03-01', end: '2026-12-01', cls: 'sky' },
    ],
})

// run: 以假瀏覽器執行, 回傳是否啟動、送入頁面之 HTML 與訊息(成功者為 null)
async function run(inp, opt) {
    let fake = makeFake(opt)
    let msg = null
    let { launched, ret } = await withFakeBrowser(fake.browser, () => WGanttchart(inp).catch((err) => {
        msg = err.message
    }))
    return { launched, ret, msg, html: fake.html, calls: fake.calls }
}

// rejectsBeforeLaunch: 於啟動瀏覽器前以指定訊息 reject
async function rejectsBeforeLaunch(inp, msg) {
    let r = await run(inp)
    assert.deepEqual({ msg: r.msg, launched: r.launched }, { msg, launched: 0 })
}

// 規格來源: sgud/rule/rulebook.md R-GANTT-API-01、README Notes
describe('WGanttchart 輸入之讀取與檢測', function() {

    useCdnLocal()

    // 規格: inp 於呼叫當下讀完, 其後改動不影響本次之圖(規則 6)
    it('呼叫後才改動 inp 者, 本次仍依呼叫當下之內容繪圖', async function() {
        let inp = getInp()
        let fake = makeFake()
        let { ret } = await withFakeBrowser(fake.browser, () => {
            let pm = WGanttchart(inp)
            inp.axisEnd = '2020-01-01'
            inp.rows[0].label = '改後'
            inp.rows[0].end = '2025-01-01'
            inp.rows[1].cls = 'navy'
            inp.rows.push({ id: 'a' })
            return pm
        })
        assert.ok(ret === FAKE_PNG)
        assert.equal(fake.html, buildHtml(getInp()))
    })

    // 規格: 每個欄位只讀一次, 檢測之值即繪圖之值(規則 6)
    it('每個欄位只讀一次', async function() {
        let n = {}
        let counted = (obj, path) => {
            let out = {}
            Object.keys(obj).forEach((k) => {
                Object.defineProperty(out, k, {
                    enumerable: true,
                    get: () => {
                        n[path + k] = (n[path + k] || 0) + 1
                        return obj[k]
                    },
                })
            })
            return out
        }
        let inp = getInp()
        inp.rows = inp.rows.map((r, i) => counted(r, `${i}.`))
        let r = await run(counted(inp, ''))
        assert.equal(r.msg, null)
        assert.equal(r.html, buildHtml(getInp()))
        let keys = ['axisStart', 'axisEnd', 'rows', ...[0, 1].flatMap((i) => ['id', 'label', 'start', 'end', 'cls'].map((k) => `${i}.${k}`))]
        assert.deepEqual(n, Object.fromEntries(keys.map((k) => [k, 1])))
    })

    // 規格: rows 為長度大於 0 之陣列, 每項為一般物件, 訊息指到不合之索引(規則 3、4); 稀疏陣列之空位視為未給
    it('rows 之空位與非物件之列於啟動瀏覽器前拒絕並指明索引', async function() {
        let [a, b] = getInp().rows
        let gap = [a]
        gap[2] = b
        let head = new Array(2)
        head[1] = a
        for (let [rows, i] of [[gap, 1], [head, 0], [new Array(2), 0], [[null], 0], [[''], 0], [[undefined], 0], [[a, []], 1]]) {
            await rejectsBeforeLaunch({ ...getInp(), rows }, `invalid inp.rows[${i}]: must be a plain object`)
        }
        await rejectsBeforeLaunch({ ...getInp(), rows: [{}] }, 'invalid inp.rows[0].id: must be a non-empty string')
        for (let rows of [[], undefined, 'abc', { 0: a, length: 1 }]) {
            await rejectsBeforeLaunch({ ...getInp(), rows }, 'invalid inp.rows: must be a non-empty array')
        }
    })

    // 規格: inp 與每列須為一般物件(dspec 輸入參數之檢測機制 O1: 原型為 Object.prototype 或 null); 缺欄位者指到該欄位
    it('inp 與列須為一般物件, 類別實例不收', async function() {
        class Data {
            constructor(o) {
                Object.assign(this, o)
            }
        }
        let inp = getInp()
        for (let v of [new Data(inp), [], null, undefined, 'x', () => {}]) {
            await rejectsBeforeLaunch(v, 'invalid inp: must be a plain object { axisStart, axisEnd, rows }')
        }
        await rejectsBeforeLaunch({}, 'invalid inp.axisStart: must be a date string YYYY-MM-DD')
        await rejectsBeforeLaunch({ ...inp, rows: [inp.rows[0], new Data(inp.rows[1])] }, 'invalid inp.rows[1]: must be a plain object')

        // 對照: 無原型者與他 realm 之一般物件皆收
        let bare = Object.assign(Object.create(null), inp, { rows: inp.rows.map((r) => Object.assign(Object.create(null), r)) })
        let alien = vm.runInNewContext(`(${JSON.stringify(inp)})`)
        for (let v of [bare, alien]) {
            let r = await run(v)
            assert.equal(r.msg, null)
            assert.equal(r.html, buildHtml(getInp()))
        }
    })

    // 規格: 訊息之名稱為不合之參數名(規則 4)
    it('axisStart 與 axisEnd 各自報錯', async function() {
        for (let k of ['axisStart', 'axisEnd']) {
            await rejectsBeforeLaunch({ ...getInp(), [k]: '2026/01/01' }, `invalid inp.${k}: must be a date string YYYY-MM-DD`)
        }
        await rejectsBeforeLaunch({ ...getInp(), axisEnd: '2026-01-01' }, 'invalid inp.axisEnd: must be later than inp.axisStart')
    })

    // 規格: start 不得晚於 end, 同日合法; id 不可重複(規則 3)
    it('起迄同日者合法, 迄早於起與重複之 id 拒絕並指明索引', async function() {
        let mk = (o) => ({ ...getInp(), rows: [getInp().rows[0], { ...getInp().rows[1], ...o }] })
        let same = mk({ start: '2026-03-01', end: '2026-03-01' })
        let r = await run(same)
        assert.equal(r.msg, null)
        assert.equal(r.html, buildHtml(same))
        await rejectsBeforeLaunch(mk({ start: '2026-03-02', end: '2026-03-01' }), 'invalid inp.rows[1].end: must not be earlier than start')
        await rejectsBeforeLaunch(mk({ id: 'a' }), 'invalid inp.rows[1].id: must be unique')
    })

    // 規格: cls 只收字串, 非字串視為未給而用 azure, 不拋錯(R-GANTT-LAYOUT-01 規則 4)
    it('cls 非字串時視為 azure', async function() {
        let list = [['navy'], new String('sky'), { toString: () => 'navy' }, { toString: () => 'navy', toJSON: () => 'sky extra' }, Object.create(null), Symbol('navy'), 5, null] // eslint-disable-line no-new-wrappers
        for (let cls of list) {
            let mk = (v) => ({ ...getInp(), rows: [{ ...getInp().rows[0], cls: v }] })
            let r = await run(mk(cls))
            assert.equal(r.msg, null)
            assert.equal(r.html, buildHtml(mk('azure')))
        }
        // 對照: 字串之色票鍵照用
        assert.notEqual(buildHtml(getInp()), buildHtml({ ...getInp(), rows: getInp().rows.map((r) => ({ ...r, cls: 'azure' })) }))
    })

    // 規格: 圖高(含 2 倍解析度)超過 48000 px 即以固定訊息拒絕, 不截圖(規則 7); 必然超過之列數於啟動瀏覽器前拒絕
    it('圖高超過上限時拒絕而不截圖', async function() {
        let msg = 'invalid inp.rows: must be fewer (too many rows, image height is limited to 48000 px)'
        let ok = await run(getInp(), { height: 24000 })
        assert.deepEqual([ok.msg, ok.calls], [null, ['pid', 'newPage', 'screenshot', 'close']])
        let over = await run(getInp(), { height: 24000.5 })
        assert.deepEqual([over.msg, over.calls], [msg, ['pid', 'newPage', 'close']])

        let many = (n) => ({ ...getInp(), rows: Array.from({ length: n }, (_, i) => ({ ...getInp().rows[0], id: `k${i}` })) })
        assert.equal((await run(many(750))).msg, null) // 一列至少 32 px, 750 列恰為上限, 仍須實量
        await rejectsBeforeLaunch(many(751), msg)
        await rejectsBeforeLaunch({ ...getInp(), rows: new Array(4e9) }, msg) // 不逐一走訪
    })

})
