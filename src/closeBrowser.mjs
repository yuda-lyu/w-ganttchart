// closeBrowser: 限時關閉瀏覽器, 不拋錯: 圖已產出或已失敗, 關閉之成敗不改變呼叫端之結果
//   做法同 w-html2png: 關閉失敗或逾時而瀏覽器仍連線者, 以啟動後先取得之 pid 經 wsemi execProcessKillPid 結束整棵行程樹
//   pid 須於瀏覽器仍可回應時取得(卡住後不回應); 只在仍連線時結束: 連線中即行程仍在, pid 不會已配給他人
import pmTimeout from 'wsemi/src/pmTimeout.mjs'
import execProcessKillPid from 'wsemi/src/execProcessKillPid.mjs'

const TIME_CLOSE = 10000 // 關閉之上限(ms)
const TIME_PROBE = 5000 // 取 pid、結束行程之上限(ms)

// getBrowserPid: 經瀏覽器自身之 CDP 連線取其主行程 pid; 取不到回傳 null, 不拋錯
async function getBrowserPid(browser) {
    let core = async () => {
        let cdp = await browser.newBrowserCDPSession()
        let { processInfo } = await cdp.send('SystemInfo.getProcessInfo')
        return processInfo.find((v) => v.type === 'browser').id
    }
    return pmTimeout(core(), TIME_PROBE).catch(() => null)
}

async function closeBrowser(browser, pid) {
    let core = async () => browser.close()
    try {
        await pmTimeout(core(), TIME_CLOSE)
    }
    catch (err) {
        if (browser.isConnected()) {
            await execProcessKillPid(pid, { timeout: TIME_PROBE }).catch(() => {}) // pid 為 null 者亦 reject; 結束不了者無從再處置
        }
    }
}

export default closeBrowser
export { getBrowserPid }
