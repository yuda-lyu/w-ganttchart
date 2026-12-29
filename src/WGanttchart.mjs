// WGanttchart — 甘特圖產圖入口: 輸入正規化甘特數據 inp, 產出 PNG 圖
//   inp: 正規化甘特數據 { axisStart, axisEnd, rows }(與繪圖庫無關; 色票鍵見 buildHtml.mjs 之 PALETTE)
//   繪製: 以 Playwright 之 Chromium 渲染 vis-timeline, 2 倍解析度; 圖內不畫圖名, 橫條不帶文字
//   啟動: 一律經自有套件 w-playwright(wpw.launchChromium), 不直接依賴 playwright; 只用 Playwright 受管之 headless shell, 不用真 Chrome、Edge、完整 Chromium
//   vis-timeline 由 jsDelivr 載入(buildHtml.mjs), 產製時須可連線; 腳本載入失敗(連線失敗或回應錯誤)即拋錯, 不以不明原因逾時收場
//   回傳: Promise<Buffer>(PNG)
import wpw from 'w-playwright'
import isestr from 'wsemi/src/isestr.mjs'
import isPlainObj from 'wsemi/src/isPlainObj.mjs'
import isarr1 from 'wsemi/src/isarr1.mjs'
import isday from 'wsemi/src/isday.mjs'
import buildHtml, { CDN_HOST } from './buildHtml.mjs'
import closeBrowser, { getBrowserPid } from './closeBrowser.mjs'

const SCALE = 2 // 解析度倍率
const MAX_HEIGHT = 48000 // 圖高上限(px, 含倍率), 約 640 列: 實測 48302 px 可完整產出, 52002 px 時瀏覽器單一行程用量逾 1 GB
const MIN_ROW_HEIGHT = 32 // 一列至少之高(px, 未計倍率): 標籤之上下內距 16 加字級 16, 供開啟瀏覽器前先拒絕必然超過者

// isLibJs: 是否為繪圖庫腳本(頁面唯一載入之 .js, 來自 jsDelivr); 腳本缺失則頁面無 vis, 無法繪圖
// 同頁之樣式表(.css)不監看: vis-timeline 之 standalone 腳本已內含樣式, 僅樣式載入失敗時輸出與正常位元組相同
const isLibJs = (url) => new URL(url).pathname.endsWith('.js')

// checkHeight: 圖高超過上限即拋錯(height 未計倍率)
function checkHeight(height) {
    if (height * SCALE > MAX_HEIGHT) {
        throw new Error(`invalid inp.rows: must be fewer (too many rows, image height is limited to ${MAX_HEIGHT} px)`)
    }
}

// check: 檢測輸入並回傳只含繪圖所需欄位之新物件, 不合即拋錯; 訊息只帶參數名與索引, 不回顯輸入值
//   每個欄位只讀一次, 其後一律用回傳值: 呼叫後才改動 inp 者不影響本次之圖, 也不會繞過檢測
function check(inp) {
    if (!isPlainObj(inp)) {
        throw new Error('invalid inp: must be a plain object { axisStart, axisEnd, rows }')
    }
    let { axisStart, axisEnd, rows } = inp
    if (!isday(axisStart)) {
        throw new Error('invalid inp.axisStart: must be a date string YYYY-MM-DD')
    }
    if (!isday(axisEnd)) {
        throw new Error('invalid inp.axisEnd: must be a date string YYYY-MM-DD')
    }
    if (axisStart >= axisEnd) {
        throw new Error('invalid inp.axisEnd: must be later than inp.axisStart')
    }
    if (!isarr1(rows)) {
        throw new Error('invalid inp.rows: must be a non-empty array')
    }
    checkHeight(rows.length * MIN_ROW_HEIGHT)
    let ids = new Set()
    let outs = Array.from(rows, (r, i) => { // Array.from 逐一走訪, 稀疏陣列之空位為 undefined 而遭拒
        if (!isPlainObj(r)) {
            throw new Error(`invalid inp.rows[${i}]: must be a plain object`)
        }
        let { id, label, start, end, cls } = r
        if (!isestr(id)) {
            throw new Error(`invalid inp.rows[${i}].id: must be a non-empty string`)
        }
        if (ids.has(id)) {
            throw new Error(`invalid inp.rows[${i}].id: must be unique`)
        }
        ids.add(id)
        if (!isestr(label)) {
            throw new Error(`invalid inp.rows[${i}].label: must be a non-empty string`)
        }
        if (!isday(start)) {
            throw new Error(`invalid inp.rows[${i}].start: must be a date string YYYY-MM-DD`)
        }
        if (!isday(end)) {
            throw new Error(`invalid inp.rows[${i}].end: must be a date string YYYY-MM-DD`)
        }
        if (start > end) {
            throw new Error(`invalid inp.rows[${i}].end: must not be earlier than start`)
        }
        return { label, start, end, cls }
    })
    return { axisStart, axisEnd, rows: outs }
}

/**
 * 產製甘特圖 PNG(以 vis-timeline 繪製,需網路載 CDN)
 *
 * 日期為日曆日(不含時間與時區):時間軸、橫條之位置與年月標籤不隨執行主機之時區改變
 *
 * 瀏覽器經 w-playwright 啟動(Playwright 受管之 headless shell,不使用 Google Chrome 或 Edge),啟動命令列一律含 w-playwright 之登入守門參數(`--disable-features=…,AutofillAiWalletPrivatePasses`);
 * 受管之 headless shell 須事先安裝:`import wpw from 'w-playwright'` 後 `await wpw.ensureChromium()`(不要用 `npx playwright install`);
 * 未安裝即 reject(code 為 E_BROWSER_MISSING),其他啟動失敗亦 reject(code 為 w-playwright 之 E_ 開頭固定詞彙)
 *
 * @param {Object} inp 輸入正規化甘特數據物件,格式 { axisStart, axisEnd, rows },須為一般物件(類別實例不收);於呼叫當下讀完,其後改動不影響本次之圖
 * @param {String} inp.axisStart 輸入時間軸起始日字串,格式 'YYYY-MM-DD'
 * @param {String} inp.axisEnd 輸入時間軸結束日字串,格式 'YYYY-MM-DD',須晚於 axisStart
 * @param {Array} inp.rows 輸入橫條陣列,依序由上而下,約可容納 640 列(圖高上限 48000 px,超過即 reject),每項為一般物件 { id, label, start, end, cls? };id 為唯一鍵(不可重複),label 為左側列標籤(以純文字呈現,換行與連續空白以一個空白呈現),start、end 為橫條起迄日('YYYY-MM-DD',end 不可早於 start),cls 為色票鍵(navy、azure、sky,未給、非字串或查無視為 azure)
 * @returns {Promise} 回傳 Promise,resolve 回傳 PNG 圖之 Buffer,reject 回傳錯誤訊息;輸入不合、瀏覽器啟動失敗(含受管瀏覽器未安裝)或繪圖庫(jsDelivr)載入失敗皆 reject
 * @example
 *
 * import fs from 'fs'
 * import WGanttchart from 'w-ganttchart'
 *
 * let inp = {
 *     axisStart: '2026-01-01',
 *     axisEnd: '2027-01-01',
 *     rows: [
 *         { id: 'a', label: '需求訪談', start: '2026-01-01', end: '2026-04-01', cls: 'navy' },
 *         { id: 'b', label: '系統開發', start: '2026-03-01', end: '2026-10-01', cls: 'azure' },
 *         { id: 'c', label: '驗收交付', start: '2026-10-01', end: '2027-01-01', cls: 'sky' },
 *     ],
 * }
 *
 * let buf = await WGanttchart(inp)
 * fs.writeFileSync('gantt.png', buf)
 * // => 產出 gantt.png
 */
async function WGanttchart(inp) {
    let data = check(inp)

    let browser = await wpw.launchChromium()
    let pid = await getBrowserPid(browser) // 供關閉不了時結束該瀏覽器
    try {
        let page = await browser.newPage({ deviceScaleFactor: SCALE }) // 提高清晰度

        // 監看繪圖庫腳本之載入: 連線失敗或回應錯誤時頁面無 vis, 須明確拋錯(否則只在 15 秒元素等待逾時後以不明原因失敗)
        // 原因只記 Chromium 之網路錯誤碼(net::ERR_*)或 HTTP 狀態碼, 不帶來源回應之原文; 回應錯誤時 Chromium 另報 ERR_ABORTED, 以 HTTP 狀態碼為準
        let reason = ''
        page.on('requestfailed', (req) => {
            if (isLibJs(req.url()) && reason === '') {
                let f = req.failure()
                reason = f ? f.errorText : 'unknown'
            }
        })
        page.on('response', (res) => {
            if (isLibJs(res.url()) && res.status() >= 400) {
                reason = `HTTP ${res.status()}`
            }
        })

        await page.setContent(buildHtml(data), { waitUntil: 'networkidle' }) // 等 CDN 資源載畢
        if (reason !== '') {
            throw new Error(`failed to load vis-timeline from ${CDN_HOST} (${reason}): check network connectivity`)
        }
        await page.evaluate(() => document.fonts.ready) // 確保字型載入
        await page.locator('#gantt .vis-item').first().waitFor({ timeout: 15000 }) // 等 timeline 完成繪製
        let wrap = page.locator('.wrap')
        checkHeight((await wrap.boundingBox()).height) // 過高者截圖耗用大量記憶體或卡住, 故先拒絕
        return await wrap.screenshot()
    }
    finally {
        await closeBrowser(browser, pid) // 不拋錯, 不蓋過上列之結果或錯誤
    }
}

export default WGanttchart
