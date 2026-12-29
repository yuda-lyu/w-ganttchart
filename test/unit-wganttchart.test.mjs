import assert from 'assert'
import wpw from 'w-playwright'
import WGanttchart from '../src/WGanttchart.mjs'
import buildHtml, { PALETTE } from '../src/buildHtml.mjs'
import { isPng, assertBaseline, withPageHook } from './tools/lib.mjs'
import { useCdnLocal } from './tools/cdnLocal.mjs'

// 測試用數據: 虛構之一般性內容
const inp = {
    axisStart: '2026-01-01',
    axisEnd: '2027-07-01',
    rows: [
        { id: 'a', label: '需求訪談', start: '2026-01-01', end: '2026-04-01', cls: 'navy' },
        { id: 'b', label: '系統開發', start: '2026-03-01', end: '2026-12-01', cls: 'azure' },
        { id: 'c', label: '測試驗證', start: '2026-10-01', end: '2027-03-01', cls: 'sky' },
        { id: 'd', label: '驗收交付', start: '2027-03-01', end: '2027-07-01' },
    ],
}

// withGantt: 於真瀏覽器載入頁面, 待時間軸繪製完成後執行 fn(page)
async function withGantt(data, fn) {
    let browser = await wpw.launchChromium()
    try {
        let page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
        await page.setContent(buildHtml(data), { waitUntil: 'networkidle' })
        await page.locator('#gantt .vis-item').first().waitFor({ timeout: 15000 })
        return await fn(page)
    }
    finally {
        await browser.close()
    }
}

// 規格來源: src/WGanttchart.mjs 之 JSDoc、src/buildHtml.mjs 檔頭
describe('WGanttchart 甘特圖', function() {

    // 規格: 測試不連外部 CDN(R-GANTT-CDN-02); 本檔之 withGantt(wpw.launchChromium())與 WGanttchart(inp)皆由 useCdnLocal 掛之啟動後鉤子掛本地路由
    useCdnLocal()

    // 規格: inp 格式 { axisStart, axisEnd, rows }; 日期為 'YYYY-MM-DD'; rows 每項須有 id, label, start, end
    it('inp 不合格式時拋錯', async function() {
        await assert.rejects(() => WGanttchart(null), /invalid inp/)
        await assert.rejects(() => WGanttchart({}), /invalid inp\.axisStart/)
        await assert.rejects(() => WGanttchart({ rows: inp.rows }), /invalid inp\.axisStart/)
        await assert.rejects(() => WGanttchart({ ...inp, axisEnd: '2027/07/01' }), /invalid inp\.axisEnd/)
        await assert.rejects(() => WGanttchart({ ...inp, rows: [] }), /invalid inp\.rows/)
        await assert.rejects(() => WGanttchart({ ...inp, rows: [{ id: 'a', label: 'x', start: '2026-01-01' }] }), /invalid inp\.rows/)
        await assert.rejects(() => WGanttchart({ ...inp, rows: [{ id: 'a', label: 'x', start: 'abc', end: '2026-01-01' }] }), /invalid inp\.rows/)
    })

    // 規格: rows 一列一橫條, 依序由上而下; label 為左側列標籤
    it('列標籤與橫條依序由上而下', async function() {
        await withGantt(inp, async (page) => {
            let r = await page.evaluate(() => ({
                labels: [...document.querySelectorAll('.vis-labelset .vis-label')].map((el) => ({ t: el.textContent.trim(), top: el.getBoundingClientRect().top })),
                bars: [...document.querySelectorAll('.vis-item.vis-range')].map((el) => el.getBoundingClientRect().top),
            }))
            assert.deepStrictEqual(r.labels.map((v) => v.t), ['需求訪談', '系統開發', '測試驗證', '驗收交付'])
            assert.strictEqual(r.bars.length, 4)
            let sorted = [...r.bars].sort((a, b) => a - b)
            sorted.forEach((top, i) => {
                assert.ok(i === 0 || top > sorted[i - 1], '每列橫條應分處不同高度')
                assert.ok(top >= r.labels[i].top, `第 ${i} 列橫條應落在其標籤列內`)
            })
        })
    })

    // 規格: start/end 為橫條起迄; 時間軸範圍為 axisStart～axisEnd
    it('橫條水平位置與長度依日期成比例', async function() {
        await withGantt(inp, async (page) => {
            let r = await page.evaluate(() => {
                let c = document.querySelector('.vis-panel.vis-center').getBoundingClientRect()
                return {
                    left: c.left,
                    width: c.width,
                    bars: [...document.querySelectorAll('.vis-item.vis-range')].map((el) => {
                        let b = el.getBoundingClientRect()
                        return { left: b.left, right: b.right, cls: [...el.classList].find((v) => v.startsWith('bar-')) }
                    }),
                }
            })
            let t0 = Date.parse(inp.axisStart)
            let t1 = Date.parse(inp.axisEnd)
            let xOf = (d) => r.left + r.width * (Date.parse(d) - t0) / (t1 - t0)
            let kpCls = { a: 'bar-navy', b: 'bar-azure', c: 'bar-sky', d: 'bar-azure' }
            for (let row of inp.rows) {
                let bar = r.bars.find((b) => Math.abs(b.left - xOf(row.start)) < 4 && Math.abs(b.right - xOf(row.end)) < 4 && b.cls === kpCls[row.id])
                assert.ok(bar, `${row.id} 之橫條位置不符, 預期 ${xOf(row.start)}～${xOf(row.end)}`)
            }
        })
    })

    // 規格: cls 色票鍵 navy/azure/sky, 未給或查無視為 azure
    it('橫條配色', async function() {
        let data = { ...inp, rows: [{ ...inp.rows[0], cls: 'navy' }, { ...inp.rows[1], cls: 'sky' }, { ...inp.rows[2], cls: 'red' }] }
        await withGantt(data, async (page) => {
            let colors = await page.evaluate(() => [...document.querySelectorAll('.vis-item.vis-range')].map((el) => {
                let cs = getComputedStyle(el)
                return { cls: [...el.classList].find((v) => v.startsWith('bar-')), bg: cs.backgroundColor }
            }))
            let toRgb = (h) => `rgb(${parseInt(h.slice(1, 3), 16)}, ${parseInt(h.slice(3, 5), 16)}, ${parseInt(h.slice(5, 7), 16)})`
            let kp = {}
            colors.forEach((c) => {
                kp[c.cls] = kp[c.cls] || []
                kp[c.cls].push(c.bg)
            })
            assert.deepStrictEqual(kp['bar-navy'], [toRgb(PALETTE.navy.fill)])
            assert.deepStrictEqual(kp['bar-sky'], [toRgb(PALETTE.sky.fill)])
            assert.deepStrictEqual(kp['bar-azure'], [toRgb(PALETTE.azure.fill)], '查無之 cls 應視為 azure')
        })
    })

    // 規格: 時間軸細格一季一格, 主軸標籤為西元純年份; 靜態規劃圖不畫今日線; 橫條不帶文字
    it('時間軸標籤、無今日線、橫條無文字', async function() {
        await withGantt(inp, async (page) => {
            let r = await page.evaluate(() => ({
                major: [...document.querySelectorAll('.vis-time-axis .vis-text.vis-major:not(.vis-measure)')].map((el) => el.textContent.trim()), //.vis-measure 為引擎量字用之隱藏元素
                minor: [...document.querySelectorAll('.vis-time-axis .vis-text.vis-minor:not(.vis-measure)')].map((el) => el.textContent.trim()).filter((v) => v),
                now: document.querySelectorAll('.vis-current-time').length,
                barText: [...document.querySelectorAll('.vis-item.vis-range')].map((el) => el.textContent.trim()).join(''),
            }))
            assert.ok(r.major.includes('2026') && r.major.includes('2027'), `主軸 ${r.major}`)
            assert.ok(r.major.every((v) => /^\d{4}$/.test(v)), `主軸應為純年份 ${r.major}`)
            assert.ok(r.minor.length > 0 && r.minor.every((v) => ['1月', '4月', '7月', '10月'].includes(v)), `細格應一季一格 ${r.minor}`)
            assert.strictEqual(r.now, 0)
            assert.strictEqual(r.barText, '')
        })
    })

    // 規格: 日期為日曆日, 時間軸與橫條之位置、寬度及年月標籤不隨瀏覽器(主機)時區改變(R-GANTT-LAYOUT-01 規則 7)
    // 時區以分頁之 timezoneId 指定; premise 於頁內求值, 同時證明時區確已生效, 以及錯例之前提(本地午夜或整日不存在)確實成立
    // 預期之標籤與位置由日期推得(majors、minors 列出應有標籤之日期, 文字取其年或月; 位置與寬度和日期成比例), 並另比對各時區之量測值與 UTC 相同
    it('時間軸與橫條之標籤、位置、寬度不隨瀏覽器時區改變', async function() {
        this.timeout(600000) //7 個時區各開 4 頁, 主機滿載時逾 mocha 指令之 180 秒
        let zones = {
            'UTC': ['new Date(2026, 0, 1).getTimezoneOffset()', 0],
            'Asia/Taipei': ['new Date(2026, 0, 1).getTimezoneOffset()', -480],
            'America/New_York': ['new Date(2026, 0, 1).getTimezoneOffset()', 300], //有日光節約
            'Pacific/Pago_Pago': ['new Date(2026, 0, 1).getTimezoneOffset()', 660],
            'Pacific/Kiritimati': ['new Date(1994, 11, 31).getDate()', 1], //1994-12-31 整日不存在
            'America/Asuncion': ['new Date(2017, 9, 1).getHours()', 1], //2017-10-01 本地午夜不存在
            'Pacific/Apia': ['new Date(2011, 11, 30).getDate()', 31], //2011-12-30 整日不存在
        }
        let one = (start, end) => [{ id: 'x', label: '單列', start, end }]
        let cases = [
            {
                data: inp,
                majors: ['2026-01-01', '2027-01-01'],
                minors: ['2026-01-01', '2026-04-01', '2026-07-01', '2026-10-01', '2027-01-01', '2027-04-01', '2027-07-01'],
            },
            {
                data: { axisStart: '1994-12-31', axisEnd: '1995-01-03', rows: one('1994-12-31', '1995-01-02') },
                majors: ['1994-12-31', '1995-01-01'],
                minors: ['1995-01-01'],
            },
            {
                data: { axisStart: '2017-10-01', axisEnd: '2017-10-03', rows: one('2017-10-02', '2017-10-03') },
                majors: ['2017-10-01'],
                minors: ['2017-10-01'],
            },
            {
                data: { axisStart: '2011-12-28', axisEnd: '2012-01-02', rows: one('2011-12-30', '2011-12-31') },
                majors: ['2011-12-28', '2012-01-01'],
                minors: ['2012-01-01'],
            },
        ]
        let base = {} //UTC 之量測值, 依案序
        let browser = await wpw.launchChromium()
        try {
            for (let [timezoneId, [premise, expected]] of Object.entries(zones)) {
                for (let [k, { data, majors, minors }] of cases.entries()) {
                    let page = await browser.newPage({ viewport: { width: 1400, height: 900 }, timezoneId })
                    await page.setContent(buildHtml(data), { waitUntil: 'networkidle' })
                    await page.locator('#gantt .vis-item').first().waitFor({ timeout: 15000 })
                    let got = await page.evaluate(premise)
                    let r = await page.evaluate(() => {
                        let c = document.querySelector('.vis-panel.vis-center').getBoundingClientRect()
                        let labels = (sel) => [...document.querySelectorAll(sel)]
                            .map((el) => ({ t: el.textContent.trim(), x: el.getBoundingClientRect().left - c.left }))
                            .filter((v) => v.t && v.x > -4) //短軸時引擎另在軸左界外放一格, 不可見
                            .sort((a, b) => a.x - b.x)
                        return {
                            width: c.width,
                            major: labels('.vis-time-axis .vis-text.vis-major:not(.vis-measure)'),
                            minor: labels('.vis-time-axis .vis-text.vis-minor:not(.vis-measure)'),
                            bars: [...document.querySelectorAll('.vis-item.vis-range')]
                                .map((el) => el.getBoundingClientRect())
                                .sort((a, b) => a.top - b.top) //列序由上而下, 同 rows 之序
                                .map((v) => ({ x: v.left - c.left, w: v.width })),
                        }
                    })
                    await page.close()
                    let name = `${timezoneId} ${data.axisStart}～${data.axisEnd}`
                    let t0 = Date.parse(data.axisStart)
                    let t1 = Date.parse(data.axisEnd)
                    let xOf = (d) => r.width * (Date.parse(d) - t0) / (t1 - t0)
                    let near = (v, x, what) => assert.ok(Math.abs(v - x) < 2, `${name} ${what} 為 ${v}, 預期 ${x}`)
                    assert.strictEqual(got, expected, `${timezoneId} 時區或錯例前提未生效`)
                    assert.deepStrictEqual(r.major.map((v) => v.t), majors.map((d) => d.slice(0, 4)), `${name} 主軸文字`)
                    assert.deepStrictEqual(r.minor.map((v) => v.t), minors.map((d) => `${Number(d.slice(5, 7))}月`), `${name} 細格文字`)
                    r.major.forEach((v, i) => near(v.x, xOf(majors[i]), `${majors[i]} 主軸標籤位置`))
                    r.minor.forEach((v, i) => near(v.x, xOf(minors[i]), `${minors[i]} 細格標籤位置`))
                    assert.strictEqual(r.bars.length, data.rows.length, `${name} 橫條數`)
                    r.bars.forEach((v, i) => {
                        let row = data.rows[i]
                        near(v.x, xOf(row.start), `第 ${i} 列橫條位置`)
                        near(v.w, xOf(row.end) - xOf(row.start), `第 ${i} 列橫條寬度`)
                    })
                    if (timezoneId === 'UTC') {
                        base[k] = r
                    }
                    else {
                        assert.deepStrictEqual(r, base[k], `${name} 之量測值與 UTC 不同`)
                    }
                }
            }
        }
        finally {
            await browser.close()
        }
    })

    // 規格: 同上(日期不隨主機時區改變); 經正式入口 WGanttchart(inp), 以測試接縫使其分頁帶指定時區, 各時區產出之圖皆與標準圖一致
    // 只比對、不產製標準圖(compareOnly)
    it('各時區經 WGanttchart 所得之圖皆與標準圖一致', async function() {
        this.timeout(600000) //每個時區各啟動一次瀏覽器, 主機滿載時逾 mocha 指令之 180 秒
        let zones = ['Asia/Taipei', 'UTC', 'America/New_York', 'Europe/London', 'Pacific/Kiritimati', 'America/Asuncion', 'Pacific/Apia', 'Pacific/Pago_Pago']
        for (let timezoneId of zones) {
            let seen = []
            let hook = async (page) => seen.push(await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone))
            let buf = await withPageHook(hook, () => WGanttchart(inp), { timezoneId })
            assert.deepStrictEqual(seen, [timezoneId], '分頁之時區未生效')
            assertBaseline(buf, 'gantt', { compareOnly: true })
        }
    })

    // 規格: label 為純文字, 不成為 HTML; 任何欄位內容皆不得中斷頁面腳本
    it('列標籤逃逸與腳本不中斷', async function() {
        let label = 'A<b>x</b>&</script><script>window.__x=1</script>'
        let id = 'a</script><script>window.__y=1</script>'
        let data = { axisStart: '2026-01-01', axisEnd: '2026-07-01', rows: [{ id, label, start: '2026-01-01', end: '2026-04-01', cls: 'navy' }] }
        await withGantt(data, async (page) => {
            let r = await page.evaluate(() => ({
                text: document.querySelector('.vis-labelset .vis-label').textContent.trim(),
                b: document.querySelectorAll('.vis-labelset b').length,
                x: window.__x,
                y: window.__y,
            }))
            assert.strictEqual(r.text, label)
            assert.strictEqual(r.b, 0)
            assert.strictEqual(r.x, undefined)
            assert.strictEqual(r.y, undefined)
        })
    })

    // 規格: resolve 回傳 PNG 圖之 Buffer; 呼叫端之數據不被改動
    // 預期畫面: 左側四列標籤, 上方時間軸 2026、2027 與季度細格, 四條無文字橫條分為深藍、中藍、淺藍、中藍
    it('產出成品與標準圖', async function() {
        let snap = JSON.stringify(inp)
        let buf = await WGanttchart(inp)
        assert.ok(isPng(buf), '非 PNG')
        assert.strictEqual(JSON.stringify(inp), snap, '改動了 inp')
        assertBaseline(buf, 'gantt')
    })

    // 規格: id 為唯一鍵(JSDoc inp.rows); 不合即 reject, 且須於檢測階段拒絕(不開頁面), 不得等頁面腳本出錯後以逾時收場
    it('rows 之 id 不可重複', async function() {
        let pages = 0
        await withPageHook(() => pages++, async () => {
            await assert.rejects(() => WGanttchart({ ...inp, rows: [inp.rows[0], { ...inp.rows[1], id: inp.rows[0].id }] }), /invalid inp\.rows\[1\]\.id: must be unique/)
        })
        assert.strictEqual(pages, 0, '不應開啟頁面')
    })

    // 規格: 橫條 start、end 為起迄日, end 不可早於 start; 時間軸 axisStart 須早於 axisEnd(JSDoc inp)
    it('橫條迄日不得早於起日、時間軸迄日須晚於起日', async function() {
        await assert.rejects(() => WGanttchart({ ...inp, rows: [{ ...inp.rows[0], start: '2026-04-01', end: '2026-01-01' }] }), /invalid inp\.rows\[0\]\.end/)
        await assert.rejects(() => WGanttchart({ ...inp, axisStart: '2027-07-01', axisEnd: '2026-01-01' }), /invalid inp\.axisEnd/)
        await assert.rejects(() => WGanttchart({ ...inp, axisEnd: inp.axisStart }), /invalid inp\.axisEnd/)
    })

    // 規格: 日期須為真實存在之 YYYY-MM-DD(T1 日期字串); 非字串型別、非物件列亦拒
    it('日期須為真實存在之 YYYY-MM-DD, 列須為物件', async function() {
        await assert.rejects(() => WGanttchart({ ...inp, axisStart: '2026-02-30' }), /invalid inp\.axisStart/)
        await assert.rejects(() => WGanttchart({ ...inp, axisStart: '2026-1-1' }), /invalid inp\.axisStart/)
        await assert.rejects(() => WGanttchart({ ...inp, axisStart: new Date('2026-01-01') }), /invalid inp\.axisStart/)
        await assert.rejects(() => WGanttchart({ ...inp, rows: [{ ...inp.rows[0], end: '2026-02-30' }] }), /invalid inp\.rows\[0\]\.end/)
        await assert.rejects(() => WGanttchart({ ...inp, rows: [{ ...inp.rows[0], id: 1 }] }), /invalid inp\.rows\[0\]\.id/)
        await assert.rejects(() => WGanttchart({ ...inp, rows: [{ ...inp.rows[0], label: '' }] }), /invalid inp\.rows\[0\]\.label/)
        await assert.rejects(() => WGanttchart({ ...inp, rows: [inp.rows[0], null] }), /invalid inp\.rows\[1\]/)
        await assert.rejects(() => WGanttchart({ ...inp, rows: 'abc' }), /invalid inp\.rows/)
    })

    // 規格: 檢測訊息只帶參數名與索引, 不回顯輸入值(dspec 輸入參數之檢測機制 K9、V20)
    it('檢測訊息不回顯輸入值', async function() {
        let cases = [
            { ...inp, axisStart: 'SECRET-V' },
            { ...inp, rows: [{ ...inp.rows[0], id: 'SECRET-V' }, { ...inp.rows[1], id: 'SECRET-V' }] },
            { ...inp, rows: [{ ...inp.rows[0], start: 'SECRET-V' }] },
            { ...inp, rows: [{ ...inp.rows[0], end: 'SECRET-V' }] },
            { ...inp, rows: [{ ...inp.rows[0], label: 5, id: 'SECRET-V' }] },
        ]
        for (let c of cases) {
            await assert.rejects(() => WGanttchart(c), (e) => {
                assert.ok(!e.message.includes('SECRET-V'), `訊息回顯了輸入值: ${e.message}`)
                return true
            })
        }
    })

    // 規格: cls 查無視為 azure; 原型鏈上之名稱(constructor、toString、__proto__)不是色票鍵
    it('cls 為原型鏈上之名稱時視為 azure', async function() {
        let data = { ...inp, rows: [{ ...inp.rows[0], cls: 'constructor' }, { ...inp.rows[1], cls: 'toString' }, { ...inp.rows[2], cls: '__proto__' }, { ...inp.rows[3], cls: 5 }] }
        await withGantt(data, async (page) => {
            let cls = await page.evaluate(() => [...document.querySelectorAll('.vis-item.vis-range')].map((el) => [...el.classList].find((v) => v.startsWith('bar-'))))
            assert.deepStrictEqual(cls, ['bar-azure', 'bar-azure', 'bar-azure', 'bar-azure'])
        })
    })

    // 規格: id 為唯一鍵, 任何不重複之非空字串皆可, 且不影響圖面(R-GANTT-LAYOUT-01 規則 9); 含原型鏈上之名稱與繪圖庫之保留名稱
    it('id 為任何不重複之字串皆繪出全部列, 且圖面不隨 id 改變', async function() {
        let ids = ['constructor', '__proto__', 'hasOwnProperty', '__ungrouped__', '__background__']
        let rows = ids.map((id, i) => ({ id, label: `工作${i}`, start: `2026-0${i + 1}-01`, end: `2026-0${i + 3}-01` }))
        let data = { axisStart: '2026-01-01', axisEnd: '2026-10-01', rows }
        await withGantt(data, async (page) => {
            let r = await page.evaluate(() => ({
                labels: [...document.querySelectorAll('.vis-labelset .vis-label')].map((el) => el.textContent.trim()),
                bars: document.querySelectorAll('.vis-item.vis-range').length,
            }))
            assert.deepStrictEqual(r, { labels: rows.map((v) => v.label), bars: 5 })
        })
        let a = await WGanttchart(data)
        let b = await WGanttchart({ ...data, rows: rows.map((v, i) => ({ ...v, id: `k${i}` })) })
        assert.ok(a.equals(b), '圖面隨 id 改變')
    })

    // 規格: README Notes: label 之換行與連續空白以一個空白呈現
    it('label 之換行與連續空白以一個空白呈現', async function() {
        let data = { ...inp, rows: [{ ...inp.rows[0], label: '第一行\r\n第二行' }, { ...inp.rows[1], label: 'A\t\tB  C' }] }
        await withGantt(data, async (page) => {
            let r = await page.evaluate(() => [...document.querySelectorAll('.vis-labelset .vis-label')].map((el) => el.innerText))
            assert.deepStrictEqual(r, ['第一行 第二行', 'A B C'])
        })
    })

    // 規格: 起迄同日之橫條合法(end 不早於 start 即可), 仍繪出一條橫條
    it('起迄同日之橫條可繪出', async function() {
        let data = { axisStart: '2026-01-01', axisEnd: '2026-07-01', rows: [{ id: 'x', label: '單日', start: '2026-02-01', end: '2026-02-01', cls: 'navy' }] }
        await withGantt(data, async (page) => {
            let n = await page.evaluate(() => document.querySelectorAll('.vis-item.vis-range').length)
            assert.strictEqual(n, 1)
        })
    })

})
