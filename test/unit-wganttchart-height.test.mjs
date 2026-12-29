import assert from 'assert/strict'
import { PNG } from 'pngjs'
import WGanttchart from '../src/WGanttchart.mjs'
import { PALETTE } from '../src/buildHtml.mjs'
import { withPageHook } from './tools/lib.mjs'
import { useCdnLocal } from './tools/cdnLocal.mjs'

// getInp: n 列, 橫條皆橫跨時間軸中央
const getInp = (n) => ({
    axisStart: '2026-01-01',
    axisEnd: '2027-01-01',
    rows: Array.from({ length: n }, (_, i) => ({ id: `k${i}`, label: `工作 ${i}`, start: '2026-04-01', end: '2026-10-01', cls: 'navy' })),
})

// 規格來源: sgud/rule/rulebook.md R-GANTT-API-01 規則 7、README Notes(約可容納 640 列)
describe('WGanttchart 列數很多時', function() {

    useCdnLocal()

    // 規格: 上限內之圖完整, 不空白、不裁切、不重複; 230 列之圖高逾 16384 px(常見之材質邊長上限)
    // 於圖中央之垂直線上, 每列之橫條恰為一段, 各段等距且末段近圖底
    it('230 列之圖完整', async function() {
        let n = 230
        let png = PNG.sync.read(await WGanttchart(getInp(n)))
        assert.ok(png.height > 16384, `圖高 ${png.height}`)
        let rgb = [1, 3, 5].map((i) => parseInt(PALETTE.navy.fill.slice(i, i + 2), 16))
        let x = Math.floor(png.width * 0.55)
        let tops = []
        let inBar = false
        for (let y = 0; y < png.height; y++) {
            let k = (y * png.width + x) * 4
            let hit = rgb.every((v, i) => png.data[k + i] === v)
            if (hit && !inBar) {
                tops.push(y)
            }
            inBar = hit
        }
        assert.equal(tops.length, n)
        let gap = tops[2] - tops[1] // 首列之上邊距較小(margin.axis), 自第 2 列起等距
        assert.ok(tops.every((v, i) => i < 2 || v - tops[i - 1] === gap), '各列應等距')
        assert.ok(png.height - tops[n - 1] < gap + 80, '末列應近圖底')
    })

    // 規格: 超過上限時以固定訊息拒絕, 不截圖, 也不以逾時收場
    it('700 列時於繪製後拒絕而不截圖', async function() {
        let shots = 0
        let hook = (page) => { // 頁面仍為真, 只計截圖次數
            let locator = page.locator.bind(page)
            page.locator = (s) => {
                let loc = locator(s)
                let screenshot = loc.screenshot.bind(loc)
                loc.screenshot = (o) => {
                    shots++
                    return screenshot(o)
                }
                return loc
            }
        }
        await withPageHook(hook, () => assert.rejects(() => WGanttchart(getInp(700)), {
            message: 'invalid inp.rows: must be fewer (too many rows, image height is limited to 48000 px)',
        }))
        assert.equal(shots, 0)
    })

})
