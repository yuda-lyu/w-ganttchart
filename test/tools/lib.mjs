import assert from 'assert'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'
import wpw from 'w-playwright'
import { cdn } from './cdnLocal.mjs'

// 測試共用層: 像素比對(反鋸齒容差, 補強層)、網頁掛鉤(模擬載入失敗)與假瀏覽器

const __dir = path.dirname(fileURLToPath(import.meta.url))
const DIR_PICS = path.resolve(__dir, '../pics')
const MAX_DIFF = 100 // 容許之反鋸齒雜訊像素上限
const UPDATE = process.env.UPDATE_BASELINE === '1' // 僅產製標準圖時設定

const isPng = (buf) => Buffer.isBuffer(buf) && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47

// assertBaseline: 與 test/pics/<name>.png 比對; 不符時三聯組證據落 ./testPending/(不覆蓋、不自動刪)
// opt.compareOnly: 產製標準圖模式下仍只比對(供以同一張標準圖驗其他條件之案, 不得覆寫標準圖)
function assertBaseline(buf, name, opt) {
    let fp = path.resolve(DIR_PICS, `${name}.png`)
    if (UPDATE && !(opt && opt.compareOnly)) {
        fs.mkdirSync(DIR_PICS, { recursive: true })
        fs.writeFileSync(fp, buf)
        return
    }
    assert.ok(fs.existsSync(fp), `缺標準圖 ${name}.png`)
    let base = fs.readFileSync(fp)
    let pb = PNG.sync.read(base)
    let pc = PNG.sync.read(buf)
    let same = pb.width === pc.width && pb.height === pc.height
    let diffPng = same ? new PNG({ width: pb.width, height: pb.height }) : null
    let n = same ? pixelmatch(pb.data, pc.data, diffPng.data, pb.width, pb.height, { includeAA: false, threshold: 0.1, checkerboard: true }) : Infinity
    if (n > MAX_DIFF) {
        let dir = path.resolve('testPending')
        let ts = Date.now()
        fs.mkdirSync(dir, { recursive: true })
        fs.writeFileSync(path.join(dir, `${name}-${ts}-capture.png`), buf)
        fs.writeFileSync(path.join(dir, `${name}-${ts}-baseline.png`), base)
        if (diffPng) {
            fs.writeFileSync(path.join(dir, `${name}-${ts}-diff.png`), PNG.sync.write(diffPng))
        }
        assert.fail(`${name} 與標準圖不符: ${same ? `${n} 像素差` : `尺寸 ${pb.width}x${pb.height} 變為 ${pc.width}x${pc.height}`}, 證據於 ${dir}`)
    }
}

// withPageHook: 執行 fn 期間, 讓被測函式內部開啟之每個頁面先經 hook(page)(如攔截請求以模擬連線失敗); 結束(含拋錯)即還原
// 被測函式自行啟動瀏覽器(經 w-playwright 之 wpw.launchChromium)、無注入口(對外無 opt), 故以 w-playwright 之測試接縫 setBrowserTypeForTest 包裝:
// 替身以 next() 取得真瀏覽器(真 Playwright, 選項為 w-playwright 合併後之選項, 含守門), 再掛鉤其 newPage; 不改 src, 不直接匯入 playwright
// CDN 本地路由不由替身處理: useCdnLocal 掛之 w-playwright 啟動後鉤子套在替身回傳之瀏覽器上, 其 newPage 於本處包裝之外再包一層本地路由;
// hook 註冊之 page.route 為頁面層, 先於 context 層之本地路由執行, 故障模擬照常生效
// 限制: hook 須以頁面層路由(page.route)模擬故障; 若改用 context 層路由(page.context().route), 因 context 層以後註冊者先執行, 而本地路由於 hook 之後才掛, 故障模擬會被本地路由吞掉
async function withPageHook(hook, fn, pageOpts) {
    let restore = wpw.setBrowserTypeForTest({
        launch: async (o, next) => {
            let browser = await next()
            let newPage = browser.newPage.bind(browser)
            browser.newPage = async (po) => {
                let page = await newPage({ ...po, ...pageOpts }) //pageOpts: 併入被測函式給 newPage 之選項(如 timezoneId)
                await hook(page)
                return page
            }
            return browser
        },
    })
    try {
        return await fn()
    }
    finally {
        restore()
    }
}

// withFakeBrowser: 執行 fn 期間, 被測函式啟動時得到 fake(不開真瀏覽器, 無請求); 結束(含拋錯)即還原, 回傳 { launched, ret }
// 須於已登記 useCdnLocal() 之 describe 內呼叫: 其間暫停 CDN 接線(接線只認真瀏覽器, 遇假物件即拋錯)
async function withFakeBrowser(fake, fn) {
    let launched = 0
    let ret = await cdn.suspendInstall(async () => {
        let restore = wpw.setBrowserTypeForTest({
            launch: async () => {
                launched++
                return fake
            },
        })
        try {
            return await fn()
        }
        finally {
            restore()
        }
    })
    return { launched, ret }
}

// makeFake: 被測函式所用之最小假瀏覽器, 記錄送入頁面之 HTML(html)、呼叫次序(calls); 比真瀏覽器少了繪圖、請求與行程, 該三者由真瀏覽器之案驗證
// opt.height: 量得之圖高(未計倍率); opt.failWith: 設定頁面內容時拋出之錯誤; opt.close、opt.connected、opt.pid: 關閉之行為、是否仍連線、主行程 pid
const FAKE_PNG = Buffer.from('fake-png')
function makeFake(opt = {}) {
    let st = { html: '', calls: [] }
    let page = {
        on() {},
        setContent: async (html) => {
            st.html = html
            if (opt.failWith) {
                throw opt.failWith
            }
        },
        evaluate: async () => {},
        locator: () => ({
            first: () => ({ waitFor: async () => {} }),
            boundingBox: async () => ({ x: 0, y: 0, width: 1260, height: opt.height || 249 }),
            screenshot: async () => {
                st.calls.push('screenshot')
                return FAKE_PNG
            },
        }),
    }
    st.browser = {
        newBrowserCDPSession: async () => {
            st.calls.push('pid')
            return { send: async () => ({ processInfo: [{ type: 'GPU', id: 1 }, { type: 'browser', id: opt.pid }] }) }
        },
        newPage: async () => {
            st.calls.push('newPage')
            return page
        },
        close: async () => {
            st.calls.push('close')
            return opt.close && opt.close()
        },
        isConnected: () => opt.connected === true,
    }
    return st
}

export { isPng, assertBaseline, withPageHook, withFakeBrowser, makeFake, FAKE_PNG }
