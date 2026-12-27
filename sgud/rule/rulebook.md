# 規則帳本

本檔為套件設計與開發階段之規則帳本(藍圖),為要求程式碼須長成什麼樣,或由規格產出之測試(項目/說明/流程)有哪些,包含軸、單一擁有者、已知限制、破壞性變更紀錄,以及對應是哪些測試檔案或指令等,由agent自行編列、擴充與維護.當前已做到哪些記於`sgud/state/state.md`.過長時依類型拆為`rulebook_<類型>.md`,本檔只留索引.

## R-GANTT-API-01 入口 `WGanttchart(inp)`:介面、輸入檢測與失敗通道

- 依據: 本套件定位(由正規化甘特數據產製 PNG);輸入參數之檢測機制(dspec,K2/K9/V19/V20,T1 日期字串;草案);使用者與主控裁定「維持 `WGanttchart(inp)`,不預留 opt」.
- 單一擁有者: `src/WGanttchart.mjs` 之 `check(inp)`.
- 規則:
  1. 預設匯出 `WGanttchart(inp)`(async),回傳 `Promise<Buffer>`(PNG);**無 opt**,不新增選項;主檔不加具名匯出(`dist` 之 UMD 為 `module.exports = 函數`).
  2. 數據 `{ axisStart, axisEnd, rows: [{ id, label, start, end, cls? }] }`;`axisStart`、`axisEnd`、`start`、`end` 為真實存在之 `YYYY-MM-DD`(wsemi `isday`);`id`、`label` 為非空字串.
  3. 檢測項(皆一般參數,必給,不合即 reject,先於開啟瀏覽器):`inp` 須為一般物件;日期格式;`axisStart` 須早於 `axisEnd`;`rows` 非空陣列且每項為物件;`id` 不重複;`label`、`start`、`end` 有效;`start` 不得晚於 `end`(同日合法).
  4. 訊息格式 `invalid <名稱>: must be <種類描述>`(英文、固定詞彙,V19),名稱為參數名或帶索引(`inp.rows[2].end`);**不回顯輸入值**(K9、V20).`cls` 為可省略之鍵:未給或查無視為 azure,不報錯(K3).
  5. 失敗通道: 一律 reject(async 函式內 throw),不同步 throw(dspec 失敗通道 5.1);瀏覽器啟動失敗亦 reject,`code` 為 w-playwright 之固定詞彙(`E_BROWSER_MISSING`、`E_LAUNCH`、`E_LAUNCH_TIMEOUT`、`E_ENV` 等),本套件不改寫、不包裝(R-GANTT-PW-01).
  6. 不改動呼叫端之 `inp`.
- 站點全集: 檢測只在 `check()` 一處;`rows[i]` 之鍵 `id/label/start/end/cls` 共 5 個,前 4 個必給並檢測,`cls` 查表.
- 盤點指令: Grep `src/` 搜 `throw new Error` → 每條訊息須為 `invalid ` 或 `failed to load ` 開頭且不含 `${r.` / `${inp.` 之值插值(索引 `${i}` 除外).
- 已知限制: ①列落在時間軸範圍外時由 vis-timeline 裁切,**全部列皆在範圍外**時無橫條可畫,以 15 秒元素等待逾時 reject(Playwright `TimeoutError`,訊息不指明原因);②逾時類(CDN 無回應)由 Playwright 之 `TimeoutError` 收場,訊息為其原文.
- 測試: `test/unit-wganttchart.test.mjs`(「inp 不合格式時拋錯」「rows 之 id 不可重複」「橫條迄日不得早於起日、時間軸迄日須晚於起日」「日期須為真實存在之 YYYY-MM-DD, 列須為物件」「檢測訊息不回顯輸入值」「產出成品與標準圖」).

## R-GANTT-LAYOUT-01 版面與固定行為:不得改動,新需求須先經主責確認

- 依據: 本套件承接原實作之版面,須與原實作產出之圖像素級相同(標準圖 `test/pics/gantt.png`);版面常數與標準圖沿用,要調整者須先經確認,不自行改.
- 單一擁有者: `src/buildHtml.mjs` 之常數與樣式.
- 規則:
  1. 圖寬 `WIDTH = 1200` px;2 倍解析度(`deviceScaleFactor: 2`);圖內不畫圖名;橫條不帶文字(`content: ''`);不畫今日線(`showCurrentTime: false`);`stack: false`;`selectable/moveable/zoomable: false`;`orientation: 'top'`;`margin: { item: 8, axis: 6 }`.
  2. 時間軸細格一季一格(`STEP_MONTHS = 3`,`timeAxis: { scale: 'month', step: 3 }`);主軸標籤為西元純年份;細格標籤為 `N月`.
  3. 字型固定微軟正黑體(`"微軟正黑體", "Microsoft JhengHei", sans-serif`),須於 Windows 或已安裝該字型之環境產製;標準圖亦於此環境產製.
  4. 色票 `PALETTE` 僅 `navy`、`azure`、`sky` 三階藍;`cls` 未給或查無(含原型鏈名稱如 `constructor`、非字串)一律 azure(以 `hasOwnProperty` 判定).
  5. **已刻意不提供,不得補回**: 橫條 `content`、`parts`(分段);`opt.width`、`opt.stepMonths`、`opt.rocYear`;色票 gray、green、teal、orange、blue、purple、red 與其文字色;對外匯出 `buildHtml`(`buildHtml.mjs` 為內部模組,僅供測試匯入).
  6. 標準圖 `test/pics/gantt.png` 只因有效內容改變而重產,且須取得授權;不得為遷就現況而重產.
  7. **日期為日曆日,頁面一律以 UTC 解讀,不隨瀏覽器(主機)時區改變**(2026-12-04 使用端裁示): 時間軸刻度、橫條起迄之位置與寬度、年月標籤,任何時區皆相同.三處須同時成立: ①`options.moment: (d) => vis.moment(d).utc()`(時間軸刻度以 UTC 計);②`options` 之 `start`、`end`、`min`、`max` 與每一橫條之 `start`、`end` 一律傳 `new Date('YYYY-MM-DD')`(依 ECMAScript,date-only 字串即 UTC 午夜),**不得直接傳字串**——vis-timeline 對字串以本地時間之 `moment(字串)` 解析,不經 `options.moment`;③標籤函數取 UTC 年月(`getUTCFullYear`、`getUTCMonth`).任一處只改一半即在某些時區偏移.
  8. **頁面腳本內之日期處理不改用 wsemi**(2026-12-04 核實;共用裁示「日期處理優先用 wsemi 之日期函數」之不適用站點): 它們是 HTML 樣板內之瀏覽器端原文,頁面不載自有套件(R-GANTT-CDN-01 規則 1),wsemi(1.9.97)亦無接收 Date／moment 取年、月之函數,所做之事是型別轉換與格式化而非曆法運算;Node 端之日期檢測已用 wsemi `isday`.
- 盤點指令: Grep `src/` 搜 `WIDTH|STEP_MONTHS|showCurrentTime|deviceScaleFactor|margin:` 確認常數只有 `buildHtml.mjs`、`WGanttchart.mjs` 各一處;改版面後以標準圖比對(`npm test`)驗證位元級等價於改前之畫面.Grep `src/buildHtml.mjs` 搜 `new Date\(` 應有 9 處出現: 程式碼 8 處(橫條起迄 2、`start`／`end`／`min`／`max` 4、標籤函數 2)、註解 1 處;搜 `getFullYear\(|getMonth\(|(start|end|min|max): inp\.|r\.end, group` 應為 0(Node 端整理資料之 `rows` 對映保留字串,不在此樣式內).
- 已知限制(皆為既有行為,2026-12-04 實測):
  - ① 年份小於 100 之主軸標籤不補零(如 `50`).
  - ② 時間軸超過約 250 年時,引擎之格線上限(1000 條)使年月標籤只畫出前段;橫條位置仍依完整時間軸.
- 測試: `test/unit-wganttchart.test.mjs`(「列標籤與橫條依序由上而下」「橫條水平位置與長度依日期成比例」「橫條配色」「時間軸標籤、無今日線、橫條無文字」「時間軸與橫條之標籤、位置、寬度不隨瀏覽器時區改變」「各時區經 WGanttchart 所得之圖皆與標準圖一致」「cls 為原型鏈上之名稱時視為 azure」「起迄同日之橫條可繪出」「產出成品與標準圖」).
  - 時區案(規則 7): 7 時區(UTC、Taipei、New_York、Pago_Pago、Kiritimati、Asuncion、Apia)× 4 組資料(長軸、1994-12-31 起、2017-10-01 起、2011-12-28 起;後三者為本地午夜或整日不存在之錯例);頁內 premise 斷言時區生效且錯例前提成立;標籤文字與位置、橫條位置與寬度對日期推得之預期值,另斷言量測值與 UTC **完全相同**(半套改法中有數種只造成次像素差,僅此斷言抓得到).
  - 標準圖案: 8 時區經 `WGanttchart(inp)`(`withPageHook` 之第三參數給分頁 `timezoneId`),`assertBaseline(…, { compareOnly: true })` 不產圖.
  - 變異(2026-12-04,鏡像根;M0 全綠): 拿掉 `moment`、年或月標籤改回本地、`start`／`end`／`min`／`max` 各單獨改回字串、只有 `start` 用 `Date`、`start`＋`end` 或 `min`＋`max` 改回字串、橫條起或迄或兩者改回字串、軸全改回字串而橫條仍用 `Date`,共 14 種皆被抓到.修前紅: 三個錯例時區各於自己之案失敗,標準圖案於 New_York 失敗(135 像素).

## R-GANTT-ESC-01 數據嵌入頁面之逃逸:label 為純文字,任何欄位不得中斷頁面腳本

- 依據: 原始實作直接 `JSON.stringify` 嵌入 `<script>`,欄位含 `</script>` 即中斷頁面,且 `label` 以 HTML 呈現(vis-timeline 之列標籤以 HTML 解析).
- 單一擁有者: `src/buildHtml.mjs` 之 `esc()` 與資料嵌入處.
- 規則:
  1. `label` 經 `esc()` 逃逸 `&`、`<`、`>` 後交給 vis-timeline(顯示文字等於輸入文字,不成為 HTML).
  2. 嵌入頁面腳本之 JSON 一律 `.replace(/</g, '\\u003c')`,使任何欄位(含 `id`)不能出現 `</script>`.
  3. 兩者缺一不可,測試分別以變異驗證.
- 盤點指令: Grep `src/buildHtml.mjs` 搜 `esc\(|u003c|JSON\.stringify`(嵌入點應只有 `const inp = ${...}` 一處).
- 測試: `test/unit-wganttchart.test.mjs`「列標籤逃逸與腳本不中斷」(`label` 與 `id` 皆放 `</script><script>…`).

## R-GANTT-CDN-01 繪圖庫由 jsDelivr 載入:精確鎖定版本,載入失敗須明確 reject

- 依據: 做法比照 w-flowchart(Node 端以 Playwright 產 PNG、CDN 載第三方);主控裁定「vis-timeline 連網;網路失敗時之錯誤訊息要明確,不得無聲產出空白圖」;dspec〈診斷輸出與遮罩〉D3(套件自身以固定詞彙組成之 reject).
- 單一擁有者: 載入位址於 `src/buildHtml.mjs`(`CDN_HOST`、`VIS_URL`,版本 `vis-timeline@7.7.3` 精確鎖定);載入監看於 `src/WGanttchart.mjs`.
- 規則:
  1. 只載第三方繪圖庫,不載自有套件;產製時須可連線 `cdn.jsdelivr.net`.
  2. 監看繪圖庫腳本(頁面唯一載入之 `.js`)之請求: `requestfailed`(記 Chromium 網路錯誤碼 `net::ERR_*`)與回應狀態 ≥ 400(記 `HTTP nnn`);頁面載入後若有失敗即 reject `failed to load vis-timeline from cdn.jsdelivr.net (<原因>): check network connectivity`(否則腳本缺失時只會在 15 秒元素等待逾時後以不明原因失敗).
  3. 原因只含錯誤碼或狀態碼,**不帶來源回應原文**;回應錯誤時 Chromium 另報 `net::ERR_ABORTED`,以 HTTP 狀態碼為準(不併列).
  4. **樣式表(`.css`)不監看**:實測 `vis-timeline@7.7.3` 之 standalone 腳本已內含樣式,僅攔截樣式表時輸出與正常位元組相同,故其載入失敗不影響結果、不視為失敗(測試以標準圖比對證明).升版時須重新確認此性質.
  5. 升版 vis-timeline 須重產並目視比對標準圖,屬版面變更,依 R-GANTT-LAYOUT-01 先經確認.
- 測試掛鉤: 被測函式自行啟動瀏覽器(`wpw.launchChromium()`)且對外無 opt,故測試以 `test/tools/lib.mjs` 之 `withPageHook(hook, fn)` 經 w-playwright 之 `setBrowserTypeForTest` 設替身(`launch: async (o, next) => { let browser = await next(); … }`,`next()` 取得真瀏覽器)暫時包裝 `launch → newPage`,對每個頁面先執行 `hook(page)`(如 `page.route` 攔截 `cdn.jsdelivr.net` 回 abort/404),結束即還原(`restore()`);不改 src,不直接匯入 `playwright`／`playwright-core`(R-GANTT-PW-01).替身內 `next()` 取得之瀏覽器於替身回傳後,由 `useCdnLocal()` 掛之 w-playwright 啟動後鉤子掛 CDN 本地路由(見 R-GANTT-CDN-02,替身不自行包路由);鉤子之路由包裝在替身之 `newPage` 包裝之外,`hook(page)` 於其內層先執行,故障模擬用之 `page.route` 註冊於頁面層,先於 context 層之本地路由執行.
- 已知限制: CDN 無回應(請求懸置)時由 Playwright 之 `setContent` 逾時(30 秒)reject,訊息為其原文(不經本套件改寫,亦未以測試覆蓋).
- 測試: `test/unit-wganttchart-load.test.mjs`(全數連線失敗、僅腳本失敗、HTTP 404、HTTP 503 訊息不帶原文、僅樣式表失敗仍與標準圖一致、未攔截可產出).

## R-GANTT-CDN-02 測試開啟之頁面不連外部 CDN:清單釘 sha256、內容定址快取、清單外之外部請求一律中止並使測試失敗

- 依據: 全域技能 role-coder-for-test 之「測試不連外部 CDN」(外網不穩時測試轉紅、測到之內容隨 CDN 改版而飄);使用端(Gitea 另案)要求;共用函式 w-package-tools-e2e 之 `createCdnLocal`(該套件 README §2.13、§5);主控盤查 C 類(`src/buildHtml.mjs` 於頁面自 CDN 載 vis-timeline 之 css 與 UMD js).**只改測試端**: `src/` 之 CDN 網址、產品行為與輸出不變,標準圖 0 改變.
- 單一擁有者: `test/tools/cdnLocal.mjs`(`cdn` 實例、`useCdnLocal`、`markCdn`、`assertAllFromLocal`;鉤子之註冊與還原、供應之斷言只在此);清單 `test/tools/cdn.manifest.json`(入版控)由 `test/tools/cdn.roots.json` 產生.
- 規則:
  1. **清單**: 2 個網址(`vis-timeline@7.7.3` 之 `styles/vis-timeline-graph2d.min.css`、`standalone/umd/vis-timeline-graph2d.min.js`;該 CSS 無相對 `url()`,閉包即此 2 檔),sha256 與大小釘選.網址或版本改變(R-GANTT-CDN-01 規則 5 之升版)須同改 `cdn.roots.json` 並重新產生、審視差異: `node node_modules/w-package-tools-e2e/tools/genCdnManifest.mjs --roots test/tools/cdn.roots.json --out test/tools/cdn.manifest.json`(需連網;加 `--check` 重新下載比對、不寫檔,離開碼 1 為不同).
  2. **取得**: 各測試檔之 describe 內呼叫 `useCdnLocal()`,其 `before`(`this.timeout(cdn.hookTimeoutMs)`,不沿用 mocha 之 180 秒)呼叫 `cdn.ensure()`: 缺什麼取什麼,以 sha256 與大小校驗後存為內容定址快取 `test/_cache/cdn/<sha256>`(`.gitignore` 列 `test/_cache`;本庫無 `.npmignore`,npm 包＝git 版控內容,故快取不入包);跨行程只下載一次(`.lock`),`downloads.jsonl` 為每網址只下載一次之證據.**首次須連網,之後離線可跑**;離線以 `W_CDN_OFFLINE=1`(缺檔即拋 `E_CDN_OFFLINE_MISSING`,不連網).
  3. **單一啟動出口＝w-playwright 之啟動後鉤子**(w-playwright ≥ 1.0.6;2026-11-26 起,取代原「替身須經 `nextRouted(next)`」之接線): `useCdnLocal()` 於 `before`(`await cdn.ensure()` 之後)以 `restore = wpw.onBrowserCreated((t) => cdn.routeBrowser(t))` 登記鉤子,`after` 呼叫 `restore()`(只移除自己那一份).鉤子套在**最終回傳給呼叫端之瀏覽器**上,與 `setBrowserTypeForTest`(替換、非疊放)正交:src 之 `wpw.launchChromium()`、測試內直接之 `wpw.launchChromium()`、自設替身內經 `next()` 取得者皆已掛路由,替身不必也不得自行包路由.**鉤子之註冊與還原集中於 `useCdnLocal`,各測試檔不各自註冊**.鉤子失敗(`routeBrowser` 拋錯)時 w-playwright 先關閉該瀏覽器再 reject `E_LAUNCH_HOOK`(固定詞彙,原因只交其 `funLog`);替身若**回傳**非 Playwright 物件(假瀏覽器),`routeBrowser` 拋 `E_CDN_ARG` 而啟動 reject `E_LAUNCH_HOOK`——本庫之假物件替身(wpw 測試之兩個)只拋錯、不回傳,故不受影響;日後須以回傳假物件之替身驗接線者,須於未登記 `useCdnLocal()` 之 describe 內或先還原鉤子(`unit-wganttchart-cdn.test.mjs` 之 `probeHook` 為刻意例外: 於已登記之 describe 內以假物件替身量測鉤子是否在,鉤子拋 `E_LAUNCH_HOOK` 即量測訊號,結束即還原替身).**故障模擬須用頁面層路由**(`page.route`;`withPageHook` 之 `hook(page)` 於本地路由掛上之前執行,若改用 context 層路由,因後註冊者先執行,會被本地路由吞掉).`before` 之時限仍為 `cdn.hookTimeoutMs`(其內不啟動瀏覽器;本庫之瀏覽器於 `it` 內啟動、受管 headless shell 已安裝、不用 `autoInstall`,故不另掛 `wpw.LAUNCH_HOOK_TIMEOUT_MS`).
  4. **表外一律失敗**: 每案前後夾 `cdn.violationMark()`／`cdn.assertNoViolation(mark)`(`useCdnLocal({ guard: false })` 除外,僅供刻意製造違規之案,現只有 `unit-wganttchart-cdn.test.mjs` 之表外請求案);`routeBrowser` 預設於 `browser.close()` 後有違規即拋 `E_CDN_EXTERNAL`(src 之 `finally` 會 `close()`).清單外之 http(s) 中止並記錄.
  5. **故障模擬不計違規**: `unit-wganttchart-load.test.mjs` 之 `page.route`(abort、fulfill)註冊於頁面層,先於本地路由執行;其攔截之網址皆在清單內,亦不被 `request` 事件觀察者記為違規(實測).
  6. Node 端無外部 `fetch`(`src`、`test` 皆無 `fetch(`),故不呼叫 `cdn.patchFetch()`;日後 Node 端新增外部 `fetch` 者須補.
  7. 回送位址預設放行(共用函式之預設);本庫之測試不起本機伺服器.
  8. **供應之斷言看有無,不看次數**(2026-12-25 起,取代原「供應總次數等於清單數」): 各啟動路徑案於啟動前取 `markCdn()`,關閉瀏覽器後呼叫 `assertAllFromLocal(mark)`,斷言自標記起①無清單外之請求,亦無清單內之網址改由他處供應(`cdn.assertNoViolation`);②清單內每個網址皆曾由本地副本供應(共用函式之 `served` 事件所記網址去重後,等於清單之網址).同一網址請求幾次由瀏覽器決定,與是否接線無關: Chromium 161 對以 `page.setContent` 開啟而同時有外部樣式表與外部腳本之頁面,樣式表請求兩次.總次數相等也不證明每個網址都有供應(一個兩次、另一個零次時總數相同).
- 站點全集(瀏覽器啟動路徑;皆由啟動後鉤子掛路由): A `src/WGanttchart.mjs` 之 `wpw.launchChromium()`;B `test/unit-wganttchart.test.mjs` 之 `withGantt`(`wpw.launchChromium()`;`unit-wganttchart-cdn.test.mjs` 之路徑 B 案與表外請求案亦同);C `test/tools/lib.mjs` 之 `withPageHook`(自設替身,替身內 `next()`);D `test/unit-wganttchart-wpw.test.mjs` 首案之自設替身(`return next()`);同檔另二替身只拋錯、不啟動瀏覽器(鉤子不套).自設替身之站點全集 ＝ C、D 兩處.
- 盤點指令: `rg -n "onBrowserCreated|routeBrowser|routeLaunch|nextRouted|routedLaunch" test`(只應命中 `test/tools/cdnLocal.mjs` 與 `unit-wganttchart-cdn.test.mjs` 本身);`rg -n "useCdnLocal\(" test`(每個 `test/*.test.mjs` 之每個 describe 皆須登記);`rg -n "setBrowserTypeForTest\(" test`(只應命中 `lib.mjs`、`unit-wganttchart-wpw.test.mjs`、`unit-wganttchart-cdn.test.mjs` 之量測用替身,`cdnLocal.mjs` 不得命中);`rg -n "served\.browser|vs\.length" test`(不應命中:供應與違規皆不比次數);前兩者已由 `unit-wganttchart-cdn.test.mjs`「盤點」案自動檢查(去註解與字串後比對),鉤子是否實際生效與是否還原由該檔之動態案判定(見已知限制④).
- 斷網驗收(可重跑;於套件根,快取已備妥): 設 `W_CDN_OFFLINE=1` 與 `NODE_OPTIONS=--import=<套件根>/test/tools/offlineBlocker.mjs` 之 file: 網址(該預載模組使瀏覽器之任何主機名稱皆無法解析、全域 fetch 拒外部,`W_OFFLINE_BLOCK_LOG` 可記錄攔截)後執行 `npm test`: 2026-11-25 首版:修後 29 案全綠、修前(HEAD)同環境 11 案紅(皆為繪圖庫載入失敗或 15 秒元素等待逾時);2026-11-26 改用啟動後鉤子後,同環境(鏡像根、`--exit`)4 檔 31 案全綠(變異清單之 M0).
- 已知限制: ①清單只涵蓋頁面載入之 2 檔,頁面動態載入之其他外部資源(現無)會被記為違規而使測試失敗,屆時補列 roots;②放行之回送位址、`allow`、SharedWorker 與 Worker 內 WebSocket 等共用函式之限制見其 README §2.13〈限制〉;③`afterEach` 之違規斷言為 `close()` 拋錯之備援(漏關閉或關閉之錯誤被吞時才作用),由「mocha 層級」案(另起 mocha 子行程跑夾具,斷言關閉之錯誤被吞者於 after each 掛鉤失敗)單獨鎖住;它一旦失敗,mocha 略過同 describe 之後續案並把錯誤標在「after each」掛鉤;④盤點(`unit-wganttchart-cdn.test.mjs`)為文字掃描(去註解與字串後比對),以字串取屬性(如 `wpw['onBrowserCreated']`)或正規式字面值含 `//` 時可能漏抓,`describe.only`／`describe.skip` 不計入 describe 數,同檔「一個漏登記、另一個重複登記」之組合使次數互抵而掃不到(皆由下列動態案兜底);主檢查為動態案:「鉤子已掛」案(`probeHook`: 以替身回傳假瀏覽器,鉤子在則 w-playwright 先關閉該物件並 reject `E_LAUNCH_HOOK`,不在則原樣回傳;不啟動真瀏覽器)、各啟動路徑之 `assertAllFromLocal`(規則 8)、啟動出口之 `cdn.isRouted`(B: 瀏覽器;C: 頁面之 context)、末列 describe 之「已還原」案(`after` 確實還原;其前提 `hookSeen` 由前列 describe 之「鉤子已掛」案設定,單獨 `--grep` 只跑該案時前提不成立而失敗,不空轉通過);⑤鉤子失敗時 `E_LAUNCH_HOOK` 不帶原因(原因只交 w-playwright 之 `funLog`),故 `routeBrowser` 本身之失敗診斷不如原 `nextRouted` 之 `console.error`;現行 `routeBrowser` 只在參數非 Playwright 物件時拋錯,本庫無此情形,不另加診斷(YAGNI);⑥同一網址有多次請求時,只要一次由本地副本供應即視為已供應;其餘各次若由他處供應並完成,由規則 8①揭露,若被中止或連線失敗則不揭露(共用函式之觀察者不記此類).
- 變異驗證(2026-11-26,鏡像根 `./tmp` 內只複製檔案、不建目錄連結,錨點須恰 1 次,跑法同斷網驗收之環境): 全部擊殺——不掛鉤子(19 案紅,含路徑 A/B/C、「鉤子已掛」、盤點)、掛空鉤子 `(t) => t`(18 案紅,靜態計數仍 1,只有動態案抓得到)、`after` 未還原(移除 `restore()`,盤點與「已還原」案紅)、`after` 未還原而文字仍有 `restore()`(條件恆假;只有「已還原」案紅)、他檔自行註冊鉤子(盤點紅)、舊接線殘留(盤點紅)、某檔之 describe 未登記 `useCdnLocal()`(盤點紅)、重複註冊鉤子(盤點與「已還原」案紅)、只跑末列「已還原」案(前提守門紅)、`withPageHook` 不呼叫 `hook(page)`(載入測試 5 案紅,證明新接線下故障模擬之鑑別力仍在).
- 變異驗證(2026-12-25,規則 8;鏡像根,環境同上,playwright-core 1.65.2 與 1.66.1 各跑一次): 清單少一個網址、頁面多一個清單外網址、清單內之網址改由他處供應、清單內之網址被中止、頁面不再載入清單內之網址,五者皆使路徑 A、B、C 三案紅.斷言各部分之對照: 拿掉規則 8②後「被中止」三案全綠(中止不記違規,②不可省);忽略標記後「只有第一頁有供應」三案全綠(標記不可省);拿掉規則 8①且 `close()` 不拋錯時,「多一個清單外網址」之 A 案本身轉綠,只剩 after each 掛鉤紅.路徑 D 改用同一組斷言後,樣式表被中止時兩種版本皆紅(改前皆綠).
- 測試: `test/unit-wganttchart-cdn.test.mjs`(清單之根等於產品頁面載入之外部網址、「鉤子已掛」、啟動路徑 A/B/C 之清單內每個網址皆由本地副本供應且無清單外之請求〔規則 8;B、C 並斷言啟動出口 `isRouted`〕、盤點、表外請求被中止並記違規且關閉時拋 `E_CDN_EXTERNAL`、mocha 層級: 夾具測試之外部請求使該測試失敗〔含關閉之錯誤被吞者於 after each 掛鉤失敗〕、末列 describe「前列 describe 結束後鉤子已還原」);各檔之 `useCdnLocal()`(`unit-wganttchart.test.mjs`、`unit-wganttchart-load.test.mjs`、`unit-wganttchart-wpw.test.mjs`,後者首案另斷言路徑 D 之清單內每個網址皆由本地副本供應).

## R-GANTT-TEST-01 標準圖比對:反鋸齒感知容差,度量為 pixelmatch 8

- 依據: 全域測試規範(語意斷言為主、pixel baseline 為補強層、容差非 byte-exact);使用端對外部依賴保持最新之裁示(Gitea 建議檔「測試之影像比對改用 pixelmatch 8」,主控定案).
- 單一擁有者: `test/tools/lib.mjs` 之 `assertBaseline(buf, name)`(測試檔皆經此比對,不另寫第二份).
- 規則:
  1. 以 `pixelmatch`(devDependencies `^8.0.0`,lock 釘 8.0.0)計差異像素數,選項固定 `{ includeAA: false, threshold: 0.1, checkerboard: true }`;8 之色差度量為 OKLab HyAB(7 為 YIQ),無選項可還原 7 之判定;`checkerboard: true` 為透明背景下以棋盤格為底合成後再比,對本套件不透明之圖無影響.
  2. 容差 `MAX_DIFF = 100` 像素,不放寬、不改 `threshold`;尺寸不同直接失敗;缺標準圖即失敗.
  3. 比對失敗之三聯組證據(capture/baseline/diff)落 `./testPending/`,不覆蓋、不自動刪.
  4. 標準圖只因有效內容改變而重產(`UPDATE_BASELINE=1` 搭 `--grep <案名>`),且須取得授權;度量升版造成之差異,先分類為「僅度量之差」與「內容真改」,前者經目視確認畫面未變且取得授權者才重產,不整批、不放寬容差.
- 盤點指令: Grep `test/` 搜 `pixelmatch\(` 應只有 `test/tools/lib.mjs` 一處;`npm ls pixelmatch` 應為 8.x.
- 測試: `test/unit-wganttchart.test.mjs`「產出成品與標準圖」、`test/unit-wganttchart-load.test.mjs`「僅樣式表失敗仍與標準圖一致」.

## R-GANTT-PW-01 Chromium 系瀏覽器一律經 w-playwright 啟動:不直接依賴 playwright／playwright-core,只用受管 headless shell

- 依據: Chromium 系瀏覽器(真 Chrome 153 起、完整 Chromium、Edge)每啟動一個新的根行程,即以錯誤密碼替目前之 Windows 使用者呼叫一次 `LogonUser`,10 分鐘內 10 次即鎖住帳號;自有套件 w-playwright 於每次啟動合併出恰一串 `--disable-features`(Playwright 預設＋`AutofillAiWalletPrivatePasses`＋呼叫端自給者)並統一 Playwright 版本(`playwright-core` 精確 1.64.1);w-playwright 帳本 R-PW-ONLY(啟動一律經 w-playwright)、R-PW-WIRING(使用端接線測試).
- 單一擁有者: `src/WGanttchart.mjs` 之 `wpw.launchChromium()`(本套件唯一啟動點).
- 規則:
  1. `src`、`test`、`toolg` 與其他 `.mjs`／`.js` 不得以靜態匯入、動態 `import()`、`require` 引用 `playwright`／`playwright-core`;`package.json` 不宣告兩者,依賴 `w-playwright`(`dependencies`,`^1.0.1`;`pixelmatch`、`pngjs` 等測試用者在 `devDependencies`).
  2. 啟動點只有一個,選項不給 `channel`、`executablePath`、`headless: false`(只用 Playwright 受管之 headless shell,不啟動真 Chrome、Edge、完整 Chromium);改用系統瀏覽器屬行為變更,須先經確認並補測試與 README.
  3. 啟動失敗(含受管瀏覽器未安裝)由 w-playwright 之固定詞彙錯誤(帶 `code`)reject,本套件不攔截、不改寫;不使用 `autoInstall`(預設關,不隱含網路下載),取得受管瀏覽器之方式寫於 README(`wpw.ensureChromium()`,不寫 `npx playwright install`;離線以 `PLAYWRIGHT_BROWSERS_PATH`).
  4. 測試模擬頁面事件一律經 `wpw.setBrowserTypeForTest`(`test/tools/lib.mjs` 之 `withPageHook`),不替換 `chromium` 物件.
  5. 接線測試斷言替身確被呼叫、選項無 `channel`／`executablePath`／有頭、命令列恰一個 `--disable-features` 且為 `args` 最後一個元素並含 `AutofillAiWalletPrivatePasses`;替身發現選項要求系統瀏覽器或有頭時不真啟動(以拋錯代替).
- 站點全集: 啟動點 1(`src/WGanttchart.mjs`);測試端啟動 2(`test/unit-wganttchart.test.mjs` 之 `withGantt` 經 `wpw.launchChromium()`;`test/tools/lib.mjs` 之 `withPageHook` 經 `setBrowserTypeForTest` 之替身內 `next()`〔回傳後由 `useCdnLocal()` 之啟動後鉤子掛 CDN 本地路由,R-GANTT-CDN-02〕);皆為 headless shell.
- 盤點指令(命中須為 0;先以 w-playwright 之 `src/_pw.mjs` 確認指令有效):

```
rg -n --glob '*.{mjs,js}' --glob '!**/node_modules/**' --glob '!**/dist/**' "(from\s+|import\(\s*|require\(\s*)['\"\`]playwright(-core)?['\"\`/]" <套件根>
rg -n --glob '**/package.json' --glob '!**/node_modules/**' "\"playwright(-core)?\"\s*:" <套件根>
rg -n "wpw\.(launchChromium|launchChromiumPersistent)\(" src
```

  第三條應只有 1 處且括號內無 `channel`／`executablePath`／`headless: false`.
- 測試: `test/unit-wganttchart-wpw.test.mjs`(「啟動選項含守門且只用受管 headless shell,並可經 next() 真啟動產圖」「啟動失敗時 reject(帶 code),且僅啟動一次」「輸入不合時不啟動」);`test/unit-wganttchart-load.test.mjs` 與 `test/unit-wganttchart.test.mjs` 之「rows 之 id 不可重複」「未攔截時可正常產出」亦經同一接縫.變異(單點改 `src` 之啟動點,三種皆被抓到): 改為直接以 `playwright-core` 啟動、改指定 `channel: 'chrome'`、改 `headless: false`.

## R-GANTT-BUILD-01 發布與建置機制:一律依 dspec,不自創

- 依據: dspec〈自有套件之發布與建置腳本〉(A 型,使用者 2026-11-02 裁示統一機制)、〈自有套件之npm發布範圍〉、〈自有套件之瀏覽器端取用與gh-pages〉.
- 規則:
  1. `script.txt`(使用者維護,agent 不改)與 `toolg/`:`addVersion`、`modifyReadme`、`cleanFolder`、`genDocsDist` 為一行呼叫 w-package-tools 同名函數;`gDistRollup.mjs` 以 `'./src'`、`'./dist'`,呼叫 `rollupFiles`(`fns: 'WGanttchart.mjs'`,`nameDistType: 'kebabCase'`,選項寫於本檔);**不另立**推導路徑、共用設定檔、包裝層.
  2. `w-playwright`(自有套件,精確釘 `playwright-core` 版本)為 Node 端執行期依賴,列為 `external`/`globals`(`'w-playwright': 'w-playwright'`,先例 w-hc2png 之外部化 w-html2png),不打包進 `dist`(打進來會繞開其精確釘版);`wsemi` 由 rollup 解析打入;vis-timeline 由 CDN 於頁面內載入,非 import.
  3. 不提供 `.npmignore`: 無外部執行檔,無單一資料夾 ≥ 10MB 之非程式碼資料;npm 包＝git 版控內容(`.gitignore` 保留 `CLAUDE*.md`,不排除 `sgud`).
  4. `dist/`、`docs/`(含 `docs/dist/`)隨先例入版控,由發布流程重建;不手改.
  5. `package.json` 之 `version` 由發布流程遞增,agent 不改;scripts 僅 `test`(`mocha --no-parallel "test/*.test.mjs" --timeout 180000`)與 `deploy`.
- 盤點指令: 主控之建置盤點工具(`inventory-build.mjs`);本地驗證見 state.md 之建置列.
