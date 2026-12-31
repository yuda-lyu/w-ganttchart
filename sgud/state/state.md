# 狀態

本檔記載當前已開發功能之最新狀態(各功能做到哪裡、對應之規則帳本條目與測試檔、已知缺口與待辦、最近一次驗證或發布之版本),只記現況、不寫過程(過程寫入`sgud/exp/experience.md`).規則帳本為藍圖(`sgud/rule/rulebook.md`,測試類在 `rulebook_test.md`),兩者比對即知尚未做到者.過長時依功能類型拆為`state_<類型>.md`,本檔只留索引.

## 功能現況

| 功能 | 狀態 | 規則帳本 | 測試 |
|---|---|---|---|
| 入口 `WGanttchart(inp)`:正規化甘特數據 → PNG Buffer(經 w-playwright 啟動 Playwright 之 headless shell + vis-timeline,2 倍解析度) | 完成 | R-GANTT-API-01、R-GANTT-LAYOUT-01 | `test/unit-wganttchart.test.mjs` |
| Chromium 系瀏覽器一律經 w-playwright 啟動(`wpw.launchChromium()`,唯一啟動點;不直接依賴 `playwright`／`playwright-core`;只用受管 headless shell;README 載明 `ensureChromium()`、離線、守門參數) | 完成(2026-11-13) | R-GANTT-PW-01 | `test/unit-wganttchart-wpw.test.mjs`(接線測試,含變異)、`test/tools/lib.mjs` 之 `withPageHook`(經 `setBrowserTypeForTest`) |
| 輸入檢測(一般物件、日期、軸序、列序、id 唯一、型別、稀疏陣列;訊息指到實際不合之參數,不回顯值);檢測與複製合一,每個欄位只讀一次,呼叫後改動 `inp` 不影響該次之圖 | 完成(晚於 1.0.74) | R-GANTT-API-01 規則 3、4、6 | `test/unit-wganttchart-input.test.mjs`、`test/unit-wganttchart.test.mjs` |
| 圖高上限 48000 px(約 640 列):截圖前實量,超過即以固定訊息 reject;必然超過之列數於啟動前即拒 | 完成(晚於 1.0.74) | R-GANTT-API-01 規則 7 | `test/unit-wganttchart-height.test.mjs`、`test/unit-wganttchart-input.test.mjs` |
| 關閉瀏覽器(`src/closeBrowser.mjs`):關閉上限 10 秒,其後仍連線者結束其行程(上限 5 秒),合計至多約 15 秒;失敗或逾時不改變該次結果 | 完成(晚於 1.0.74) | R-GANTT-PW-01 規則 6 | `test/unit-wganttchart-close.test.mjs` |
| 內部編號:列與橫條以 `g0`、`r0` 起之編號繪製,`id` 只用於檢查重複、不送入頁面;`cls` 只收字串 | 完成(晚於 1.0.74) | R-GANTT-LAYOUT-01 規則 4、9 | `test/unit-wganttchart.test.mjs`「id 為任何不重複之字串皆繪出全部列, 且圖面不隨 id 改變」、`test/unit-wganttchart-input.test.mjs`「cls 非字串時視為 azure」 |
| 內容逃逸(label 純文字、嵌入 JSON 之 `<` 逃逸) | 完成 | R-GANTT-ESC-01 | `test/unit-wganttchart.test.mjs`「列標籤逃逸與腳本不中斷」 |
| 繪圖庫載入失敗之明確 reject(連線失敗、HTTP 錯誤、僅樣式缺失) | 完成 | R-GANTT-CDN-01 | `test/unit-wganttchart-load.test.mjs` |
| 測試開啟之頁面不連外部 CDN(清單釘 sha256、內容定址快取 `test/_cache/cdn`、清單外之外部請求一律中止並使測試失敗;只改測試端,`src/` 與標準圖不變) | 完成;接線為共用函式之 `cdn.useMocha` 與 `cdn.install`(`useCdnLocal()` 內一行),供應之斷言看有無、不看次數(規則 8);首次須連網取得 2 個檔,其後離線可跑(`W_CDN_OFFLINE=1`) | R-GANTT-CDN-02 | `test/unit-wganttchart-cdn.test.mjs`、`test/tools/cdnLocal.mjs`、各測試檔之 `useCdnLocal()`;斷網驗收見該規則 |
| 版面與標準圖(`test/pics/gantt.png`) | 沿用原型,未重產 | R-GANTT-LAYOUT-01 | `test/unit-wganttchart.test.mjs`「產出成品與標準圖」 |
| 日期處理(日曆日;頁面一律以 UTC 解讀,不隨主機時區改變;Node 端檢測用 wsemi `isday`;頁面腳本刻意不用 wsemi;`src/` 無自寫曆法運算、不直接匯入 dayjs) | 完成(2026-12-04) | R-GANTT-API-01、R-GANTT-LAYOUT-01 規則 7、8 | `test/unit-wganttchart.test.mjs`「時間軸與橫條之標籤、位置、寬度不隨瀏覽器時區改變」「各時區經 WGanttchart 所得之圖皆與標準圖一致」「日期須為真實存在之 YYYY-MM-DD, 列須為物件」 |
| 標準圖比對度量(`test/tools/lib.mjs` 之 `assertBaseline`) | 完成:pixelmatch 8.0.0(OKLab HyAB),`{ includeAA: false, threshold: 0.1, checkerboard: true }`,容差 `MAX_DIFF = 100` | R-GANTT-TEST-01 | 同上、`test/unit-wganttchart-load.test.mjs`「僅樣式表失敗仍與標準圖一致」 |
| 發布與建置機制(`script.txt`、`toolg/`、`.gitignore` 等) | 完成,比照先例 | R-GANTT-BUILD-01 | 以 `toolg/` 逐支執行驗證(見下) |

## 已知缺口與待辦

- 全部列皆落在時間軸範圍外時,以 15 秒元素等待逾時 reject(訊息不指明原因);尚未決定是否另加檢測(R-GANTT-API-01 已知限制①).
- CDN 請求懸置(無回應)之逾時訊息為 Playwright 原文(由 `page.setContent` 逾時而來,不經 w-playwright 之啟動錯誤改寫),未以測試覆蓋(R-GANTT-CDN-01 已知限制).
- 受管 headless shell 不自動安裝(不用 `autoInstall`,不隱含網路下載):未安裝時 reject,`code` 為 `E_BROWSER_MISSING`(取得方式見 README);升版 `w-playwright`（其精確釘之 `playwright-core` 版本改變）時,受管瀏覽器之 revision 隨之改變,須重新 `ensureChromium()`,並以標準圖測試確認 0 張改變.
- 標準圖僅 1 張(4 列、含一列未給 `cls`);其他色票或長標籤之標準圖未建.
- 圖內字型為微軟正黑體,Linux 等無該字型環境產出之圖與標準圖不同(測試與標準圖皆於 Windows 產製).
- `inp` 之存取器本身拋錯者,以其原錯誤 reject,不另包裝(R-GANTT-API-01 已知限制③).
- 圖高上限只以寬 2520 px、標籤一行之圖實測;瀏覽器大版升級後未重測(量測方式見 `sgud/exp/experience.md` 測試第 28 點).

## 最近一次驗證

- 2026-12-31 外審發現之文件修正(gf1985;只改 README、sgud,`src/` 與測試未改):關閉瀏覽器之兩段上限寫明於 README.`npm test`(`w-playwright` 1.0.22、`wsemi` 1.9.132)51 passing;標準圖 0 改變.
- 2026-12-30 外審發現之修正輪(ga1802;`src/` 3 檔、測試端 7 檔、README、sgud): `npm test` 51 passing(原 33 ＋ 新增 18:輸入 8、關閉 6、圖高 2、主測試 2);標準圖 0 改變,12 組有效輸入之新舊 PNG 逐位元組相同.機械變異檢查 128 項:殺 123、補案後轉殺 3、等價 2(`setContent` 之 `waitUntil`,預設之 `load` 於本頁面效果相同);另 13 項逐項改回與自訂變異皆轉紅.未重建 `dist` 與 `docs`(屬發布流程).
- 2026-12-25 啟動路徑 A、B、C 之供應斷言改為「清單內每個網址皆由本地副本供應,且無清單外之請求」(R-GANTT-CDN-02 規則 8;只改測試端,`src/`、`package.json`、標準圖不變): `unit-wganttchart-cdn.test.mjs` 於現行之 playwright-core 1.65.2 與新版 1.66.1(Chromium 161)皆 9 passing,改前之斷言於 1.66.1 為 3 failing;清單少一個網址、頁面多一個清單外網址、某網址未由本地副本供應,於兩版皆使三案轉紅.另三檔(接線 3、載入失敗 6、主測試 15 案)於 1.66.1 全綠;於 1.65.2 除上列時限之案(以 900 秒時限單跑為通過)外全綠.標準圖 0 改變.1.66.1 以測試複本加解析掛鉤驗證,已安裝者仍為 `w-playwright` 1.0.17(1.65.2).其後啟動路徑 D(`unit-wganttchart-wpw.test.mjs`)改用同一組斷言,表外請求案亦不比次數,兩檔共 12 passing;主測試檔依時區逐一開頁或啟動之兩案各給 600 秒時限.
- 2026-12-04 日期改以 UTC 解讀(R-GANTT-LAYOUT-01 規則 7;`src/buildHtml.mjs` 之輸出 HTML 移除 7 行、新增 9 行):修前紅 2 案(標準圖案於 New_York 135 像素差;三個錯例時區各於自己之案失敗),修後綠;變異 14 種全抓到;`npm test` 33 passing,本輪 2 案另連跑 8 次皆過;8 時區經 `WGanttchart` 之 PNG 與標準圖逐位元組相同;新 `dist` 送給頁面之 HTML 等於 `src`,`npm pack` 解開安裝後實產 PNG(台北、New_York、Apia)與標準圖相同;`dist` 驗證後還原.標準圖 0 改變.
- 2026-12-04 日期處理改用 wsemi 之核實(`src/` 未改、無可改站點;R-GANTT-LAYOUT-01 規則 7、8):依賴 `wsemi` 升至 `^1.9.97`(本套件用到之函數及其遞移匯入只有 `_tz.mjs` 純新增 `utcDay`,`isday` 判定在 8 時區各 38 筆與升版前相同);新增多時區標籤測試 1 案(`test/unit-wganttchart.test.mjs`),`npm test` 由 31 增為 32 passing(連跑 5 次);`toolg/gDistRollup.mjs` 實跑,新舊 `dist` 送給頁面之 HTML 與拒絕訊息逐位元組相同;`npm pack` 解開安裝後 `require`／`import` 皆為函數,實產 PNG 與標準圖逐位元組相同;`dist` 屬發布流程重建物,驗證後還原.標準圖 0 改變.
- 版本: `package.json` 之 `version` 為 1.0.75(版號與發布由使用者之自動化流程處理,agent 不改);依賴 `w-playwright ^1.0.22`、`wsemi ^1.9.132`.
- 2026-11-26 測試路由接線改用啟動後鉤子(R-GANTT-CDN-02 規則 3;只改測試端,`src/`、`package.json`、標準圖不變;依賴 `w-playwright` 1.0.6 之 `onBrowserCreated`、devDependency `w-package-tools-e2e` 1.0.55): `npm test` 31 passing(原 29 ＋ 新增「鉤子已掛」「鉤子已還原」2 案);守門改寫為「`useCdnLocal` 已登記、鉤子已掛(動態量測)、啟動出口 `isRouted`、`after` 已還原」,10 項變異檢查(含 1 項前提守門)全擊殺(清單見該規則);標準圖 0 改變.
- 2026-11-25 測試不連外部 CDN(R-GANTT-CDN-02): 依賴 devDependency `w-package-tools-e2e ^1.0.51`(`createCdnLocal`);清單 2 網址(vis-timeline@7.7.3 之 css 與 UMD js);`npm test` 29 passing(原 22 ＋ `unit-wganttchart-cdn.test.mjs` 7);清空快取後首跑每網址只下載一次(`test/_cache/cdn/downloads.jsonl` 2 列、同一行程);斷網情境(`W_CDN_OFFLINE=1` ＋ `test/tools/offlineBlocker.mjs`)29 全綠、修前(HEAD)同環境 11 紅;標準圖 0 改變(本地副本、直連 CDN、標準圖三者之 PNG 逐位元組相同).

- 2026-11-13 遷移至 w-playwright(R-GANTT-PW-01): `npm test` 22 passing(`unit-wganttchart.test.mjs` 13、`unit-wganttchart-load.test.mjs` 6、`unit-wganttchart-wpw.test.mjs` 3),標準圖 0 張改變(「產出成品與標準圖」綠);接線測試修前紅(2 敗)修後綠,三種單點變異(繞過 w-playwright、`channel: 'chrome'`、`headless: false`)皆被抓到;`toolg/gDistRollup.mjs` 實跑通過,`dist` 僅 `require("w-playwright")`,以測試接縫對 dist 煙霧驗證啟動經 w-playwright(`dist` 為發布流程重建物,本輪驗證後還原,未改).
- 測試(遷移前之基準,2026-11-09): `npm test` 19 passing(`unit-wganttchart.test.mjs` 13、`unit-wganttchart-load.test.mjs` 6),連跑 5 次皆 19/0;標準圖 `test/pics/gantt.png`(2520x498)未重產(遷移後見上列 22 passing).
- 比對度量(2026-11-09): `pixelmatch` 由 7.2.0 升至 8.0.0(lock 釘 8.0.0),`assertBaseline` 選項加 `checkerboard: true`,容差不變;升版後全套 19 passing,標準圖 0 張重產;以測試同一份輸入產圖三次,與標準圖逐位元組相同(pixelmatch 8 差異 0 像素、最大通道差 0).
- 變異: 對輸入檢測、載入監看、逃逸、色票預設、版面常數(細格、今日線、列序、橫條文字)共 19 種單點變異,皆被測試抓到.
- 打包: `npm pack` 解開後僅用宣告之依賴安裝,`npm test` 19 passing;裸引用 14 處皆為宣告之依賴且解析於自身 `node_modules`.
- 建置(2026-11-09 全流程;2026-11-13 僅重跑 `toolg/gDistRollup.mjs`): `toolg/cleanFolder.mjs` → `npx jsdoc -c .jsdoc` → `toolg/gDistRollup.mjs` → `toolg/genDocsDist.mjs` 皆通過;`dist/w-ganttchart.umd.js` 載入為函式(現行 `dist` 仍為遷移前建置,僅 `require("playwright")`,待發布流程重建後僅 `require("w-playwright")`).
