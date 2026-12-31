# 規則帳本

本檔為套件設計與開發階段之規則帳本(藍圖),為要求程式碼須長成什麼樣,或由規格產出之測試(項目/說明/流程)有哪些,包含軸、單一擁有者、已知限制、破壞性變更紀錄,以及對應是哪些測試檔案或指令等,由agent自行編列、擴充與維護.當前已做到哪些記於`sgud/state/state.md`.過長時依類型拆為`rulebook_<類型>.md`,本檔只留索引.

## 分冊

2026-12-30 起,測試類規則移至分冊,條號不變.

| 檔 | 內容 | 條號 |
|---|---|---|
| 本檔 | 入口、版面、逃逸、繪圖庫載入、瀏覽器啟動與關閉、發布 | R-GANTT-API-01、R-GANTT-LAYOUT-01、R-GANTT-ESC-01、R-GANTT-CDN-01、R-GANTT-PW-01、R-GANTT-BUILD-01 |
| `rulebook_test.md` | 測試開啟之頁面不連外部 CDN;標準圖比對 | R-GANTT-CDN-02、R-GANTT-TEST-01 |

## R-GANTT-API-01 入口 `WGanttchart(inp)`:介面、輸入檢測與失敗通道

- 依據: 本套件定位(由正規化甘特數據產製 PNG);輸入參數之檢測機制(dspec,K2/K9/V19/V20,T1 日期字串;草案);使用者與主控裁定「維持 `WGanttchart(inp)`,不預留 opt」.
- 單一擁有者: `src/WGanttchart.mjs` 之 `check(inp)`.
- 規則:
  1. 預設匯出 `WGanttchart(inp)`(async),回傳 `Promise<Buffer>`(PNG);**無 opt**,不新增選項;主檔不加具名匯出(`dist` 之 UMD 為 `module.exports = 函數`).
  2. 數據 `{ axisStart, axisEnd, rows: [{ id, label, start, end, cls? }] }`;`axisStart`、`axisEnd`、`start`、`end` 為真實存在之 `YYYY-MM-DD`(wsemi `isday`);`id`、`label` 為非空字串.
  3. 檢測項(皆一般參數,必給,不合即 reject,先於開啟瀏覽器):`inp` 與每一列須為**一般物件**(wsemi `isPlainObj`;原型為 `Object.prototype` 或 `null`,他 realm 者亦收,類別實例不收;dspec 輸入參數之檢測機制 O1,同類之 w-guidechart 亦同);日期格式;`axisStart` 須早於 `axisEnd`;`rows` 為**長度大於 0 之陣列**(wsemi `isarr1`;不用 `isearr`,它另看首個元素是否為空,dspec A1);`id` 不重複;`label`、`start`、`end` 有效;`start` 不得晚於 `end`(同日合法).每一列**以索引走訪**(`Array.from`),稀疏陣列之空位視為 `undefined` 而拒絕;不用 `map`、`forEach`(會跳過空位).
  4. 訊息格式 `invalid <名稱>: must be <種類描述>`(英文、固定詞彙,V19),名稱為**實際不合之參數名**或帶索引(`inp.rows[2].end`):`{}` 指到缺少之欄位,不說它不是物件;`axisStart` 與 `axisEnd` 各自報錯;**不回顯輸入值**(K9、V20).`cls` 為可省略之鍵:未給、非字串或查無視為 azure,不報錯(K3).
  5. 失敗通道: 一律 reject(async 函式內 throw),不同步 throw(dspec 失敗通道 5.1);瀏覽器啟動失敗亦 reject,`code` 為 w-playwright 之固定詞彙(`E_BROWSER_MISSING`、`E_LAUNCH`、`E_LAUNCH_TIMEOUT`、`E_ENV` 等),本套件不改寫、不包裝(R-GANTT-PW-01).
  6. 不改動呼叫端之 `inp`;**檢測與複製合一**: `check(inp)` 於呼叫當下同步讀完,每個欄位只讀一次,回傳只含繪圖所需欄位之新物件,其後一律用它.呼叫後才改動 `inp`(含增刪列)者不影響該次之圖,也繞不過檢測.
  7. **圖高上限** `MAX_HEIGHT = 48000` px(含 2 倍解析度;標籤皆為一行時約 640 列,一列 74 px).截圖前量 `.wrap` 之高,超過即以固定訊息 reject(說明列數過多與上限),不截圖;一列至少 32 px(未計倍率),列數必然超過者(751 列起)於開啟瀏覽器前即拒.不自動降低解析度.上限之依據(2026-12-30 實測,headless shell 161、寬 2520 px,逐列核對橫條位置): 48302 px(650 列)以內皆完整,不空白、不裁切、不重複;52002 px(700 列)起瀏覽器單一行程用量逾 1 GB.常見之單邊 16384 px 限制於此截圖方式不成立(16408 與 22402 px 皆完整).
- 站點全集: 檢測只在 `check()` 一處(圖高另於截圖前以 `checkHeight()` 實量);`inp` 之鍵 3 個、`rows[i]` 之鍵 `id/label/start/end/cls` 共 5 個,皆只於 `check()` 之解構讀取;`id` 只供檢查重複,不出 `check()`(R-GANTT-LAYOUT-01 規則 9).
- 盤點指令: Grep `src/` 搜 `throw new Error` → 14 處,每條訊息須為 `invalid ` 或 `failed to load ` 開頭且不含 `${r.` / `${inp.` 之值插值(索引 `${i}` 與常數除外);搜 `\bisearr\b|\biseobj\b|\bisobj\b` 應為 0;`src/WGanttchart.mjs` 搜 `\binp\b[.\[]|\br\.` 於訊息字串、JSDoc 與註解之外應為 0(`check()` 以解構讀取,之後只用 `data`).
- 已知限制: ①列落在時間軸範圍外時由 vis-timeline 裁切,**全部列皆在範圍外**時無橫條可畫,以 15 秒元素等待逾時 reject(Playwright `TimeoutError`,訊息不指明原因);②逾時類(CDN 無回應)由 Playwright 之 `TimeoutError` 收場,訊息為其原文;③`inp` 之存取器(getter)本身拋錯者,以其原錯誤 reject,不另包裝(呼叫端自己之程式所拋;先於開啟瀏覽器).
- 測試: `test/unit-wganttchart.test.mjs`(「inp 不合格式時拋錯」「rows 之 id 不可重複」「橫條迄日不得早於起日、時間軸迄日須晚於起日」「日期須為真實存在之 YYYY-MM-DD, 列須為物件」「檢測訊息不回顯輸入值」「產出成品與標準圖」);`test/unit-wganttchart-input.test.mjs`(規則 3、4、6、7;以假瀏覽器取得送入頁面之 HTML 與啟動次數,不起真瀏覽器);`test/unit-wganttchart-height.test.mjs`(規則 7;真瀏覽器,230 列完整、700 列拒絕而不截圖).

## R-GANTT-LAYOUT-01 版面與固定行為:不得改動,新需求須先經主責確認

- 依據: 本套件承接原實作之版面,須與原實作產出之圖像素級相同(標準圖 `test/pics/gantt.png`);版面常數與標準圖沿用,要調整者須先經確認,不自行改.
- 單一擁有者: `src/buildHtml.mjs` 之常數與樣式.
- 規則:
  1. 圖寬 `WIDTH = 1200` px;2 倍解析度(`deviceScaleFactor: 2`);圖內不畫圖名;橫條不帶文字(`content: ''`);不畫今日線(`showCurrentTime: false`);`stack: false`;`selectable/moveable/zoomable: false`;`orientation: 'top'`;`margin: { item: 8, axis: 6 }`.
  2. 時間軸細格一季一格(`STEP_MONTHS = 3`,`timeAxis: { scale: 'month', step: 3 }`);主軸標籤為西元純年份;細格標籤為 `N月`.
  3. 字型固定微軟正黑體(`"微軟正黑體", "Microsoft JhengHei", sans-serif`),須於 Windows 或已安裝該字型之環境產製;標準圖亦於此環境產製.
  4. 色票 `PALETTE` 僅 `navy`、`azure`、`sky` 三階藍;`cls` **只收字串**(先判 `typeof cls === 'string'`,再以 `hasOwnProperty` 查色票);未給、非字串(含陣列、`String` 物件、帶 `toString`／`toJSON` 之物件)或查無(含原型鏈名稱如 `constructor`)一律 azure,不拋錯.
  5. **已刻意不提供,不得補回**: 橫條 `content`、`parts`(分段);`opt.width`、`opt.stepMonths`、`opt.rocYear`;色票 gray、green、teal、orange、blue、purple、red 與其文字色;對外匯出 `buildHtml`(`buildHtml.mjs` 為內部模組,僅供測試匯入).
  6. 標準圖 `test/pics/gantt.png` 只因有效內容改變而重產,且須取得授權;不得為遷就現況而重產.
  7. **日期為日曆日,頁面一律以 UTC 解讀,不隨瀏覽器(主機)時區改變**(2026-12-04 使用端裁示): 時間軸刻度、橫條起迄之位置與寬度、年月標籤,任何時區皆相同.三處須同時成立: ①`options.moment: (d) => vis.moment(d).utc()`(時間軸刻度以 UTC 計);②`options` 之 `start`、`end`、`min`、`max` 與每一橫條之 `start`、`end` 一律傳 `new Date('YYYY-MM-DD')`(依 ECMAScript,date-only 字串即 UTC 午夜),**不得直接傳字串**——vis-timeline 對字串以本地時間之 `moment(字串)` 解析,不經 `options.moment`;③標籤函數取 UTC 年月(`getUTCFullYear`、`getUTCMonth`).任一處只改一半即在某些時區偏移.
  8. **頁面腳本內之日期處理不改用 wsemi**(2026-12-04 核實;共用裁示「日期處理優先用 wsemi 之日期函數」之不適用站點): 它們是 HTML 樣板內之瀏覽器端原文,頁面不載自有套件(R-GANTT-CDN-01 規則 1),wsemi(1.9.97)亦無接收 Date／moment 取年、月之函數,所做之事是型別轉換與格式化而非曆法運算;Node 端之日期檢測已用 wsemi `isday`.
  9. **繪圖一律用內部編號,不用呼叫端之 `id`**: 列為 `g0` 起,橫條為 `r0` 起,次序由 `order` 決定;`id` 不送入頁面.vis-timeline 以一般物件索引列,`id` 為原型鏈上之名稱時逾時,為其保留之 `__ungrouped__`、`__background__` 時**漏列而不報錯**(圖面與少一列者相同).
  10. `label` 之換行與連續空白以一個空白呈現(HTML 之預設排版;2026-12-30 主控裁定不改程式,只於 README 與 JSDoc 寫明).
- 盤點指令: Grep `src/` 搜 `WIDTH|STEP_MONTHS|showCurrentTime|deviceScaleFactor|margin:` 確認常數只有 `buildHtml.mjs`、`WGanttchart.mjs` 各一處;改版面後以標準圖比對(`npm test`)驗證位元級等價於改前之畫面.Grep `src/buildHtml.mjs` 搜 `new Date\(` 應有 9 處出現: 程式碼 8 處(橫條起迄 2、`start`／`end`／`min`／`max` 4、標籤函數 2)、註解 1 處;搜 `getFullYear\(|getMonth\(|(start|end|min|max): inp\.|r\.end, group` 應為 0(Node 端整理資料之 `rows` 對映保留字串,不在此樣式內).規則 9: Grep `src/buildHtml.mjs` 搜 `r\.id\b` 應為 0,搜 `'g' \+ i` 應為 2(列與橫條之 `group`).
- 已知限制(皆為既有行為,2026-12-04 實測):
  - ① 年份小於 100 之主軸標籤不補零(如 `50`).
  - ② 時間軸超過約 250 年時,引擎之格線上限(1000 條)使年月標籤只畫出前段;橫條位置仍依完整時間軸.
- 測試: `test/unit-wganttchart.test.mjs`(「列標籤與橫條依序由上而下」「橫條水平位置與長度依日期成比例」「橫條配色」「時間軸標籤、無今日線、橫條無文字」「時間軸與橫條之標籤、位置、寬度不隨瀏覽器時區改變」「各時區經 WGanttchart 所得之圖皆與標準圖一致」「cls 為原型鏈上之名稱時視為 azure」「起迄同日之橫條可繪出」「產出成品與標準圖」「id 為任何不重複之字串皆繪出全部列, 且圖面不隨 id 改變」〔規則 9〕「label 之換行與連續空白以一個空白呈現」〔規則 10〕);`test/unit-wganttchart-input.test.mjs`「cls 非字串時視為 azure」〔規則 4〕.
  - 時區案(規則 7): 7 時區(UTC、Taipei、New_York、Pago_Pago、Kiritimati、Asuncion、Apia)× 4 組資料(長軸、1994-12-31 起、2017-10-01 起、2011-12-28 起;後三者為本地午夜或整日不存在之錯例);頁內 premise 斷言時區生效且錯例前提成立;標籤文字與位置、橫條位置與寬度對日期推得之預期值,另斷言量測值與 UTC **完全相同**(半套改法中有數種只造成次像素差,僅此斷言抓得到).
  - 標準圖案: 8 時區經 `WGanttchart(inp)`(`withPageHook` 之第三參數給分頁 `timezoneId`),`assertBaseline(…, { compareOnly: true })` 不產圖.
  - 變異(2026-12-04,鏡像根;M0 全綠): 拿掉 `moment`、年或月標籤改回本地、`start`／`end`／`min`／`max` 各單獨改回字串、只有 `start` 用 `Date`、`start`＋`end` 或 `min`＋`max` 改回字串、橫條起或迄或兩者改回字串、軸全改回字串而橫條仍用 `Date`,共 14 種皆被抓到.修前紅: 三個錯例時區各於自己之案失敗,標準圖案於 New_York 失敗(135 像素).

## R-GANTT-ESC-01 數據嵌入頁面之逃逸:label 為純文字,任何欄位不得中斷頁面腳本

- 依據: 原始實作直接 `JSON.stringify` 嵌入 `<script>`,欄位含 `</script>` 即中斷頁面,且 `label` 以 HTML 呈現(vis-timeline 之列標籤以 HTML 解析).
- 單一擁有者: `src/buildHtml.mjs` 之 `esc()` 與資料嵌入處.
- 規則:
  1. `label` 經 `esc()` 逃逸 `&`、`<`、`>` 後交給 vis-timeline(顯示文字等於輸入文字,不成為 HTML).
  2. 嵌入頁面腳本之 JSON 一律 `.replace(/</g, '\\u003c')`,使任何欄位不能出現 `</script>`(`id` 不送入頁面,R-GANTT-LAYOUT-01 規則 9;`cls` 只送入色票鍵).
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

## R-GANTT-PW-01 Chromium 系瀏覽器一律經 w-playwright 啟動:不直接依賴 playwright／playwright-core,只用受管 headless shell

- 依據: Chromium 系瀏覽器(真 Chrome 153 起、完整 Chromium、Edge)每啟動一個新的根行程,即以錯誤密碼替目前之 Windows 使用者呼叫一次 `LogonUser`,10 分鐘內 10 次即鎖住帳號;自有套件 w-playwright 於每次啟動合併出恰一串 `--disable-features`(Playwright 預設＋`AutofillAiWalletPrivatePasses`＋呼叫端自給者)並統一 Playwright 版本(`playwright-core` 精確釘版,依已安裝之 w-playwright);w-playwright 帳本 R-PW-ONLY(啟動一律經 w-playwright)、R-PW-WIRING(使用端接線測試).
- 單一擁有者: `src/WGanttchart.mjs` 之 `wpw.launchChromium()`(本套件唯一啟動點).
- 規則:
  1. `src`、`test`、`toolg` 與其他 `.mjs`／`.js` 不得以靜態匯入、動態 `import()`、`require` 引用 `playwright`／`playwright-core`;`package.json` 不宣告兩者,依賴 `w-playwright`(`dependencies`;`pixelmatch`、`pngjs` 等測試用者在 `devDependencies`).
  2. 啟動點只有一個,選項不給 `channel`、`executablePath`、`headless: false`(只用 Playwright 受管之 headless shell,不啟動真 Chrome、Edge、完整 Chromium);改用系統瀏覽器屬行為變更,須先經確認並補測試與 README.
  3. 啟動失敗(含受管瀏覽器未安裝)由 w-playwright 之固定詞彙錯誤(帶 `code`)reject,本套件不攔截、不改寫;不使用 `autoInstall`(預設關,不隱含網路下載),取得受管瀏覽器之方式寫於 README(`wpw.ensureChromium()`,不寫 `npx playwright install`).README **不寫死 Playwright 與瀏覽器之版號**(寫「依已安裝之 w-playwright」);不能下載瀏覽器之機器以 `PLAYWRIGHT_BROWSERS_PATH` 指向放置 `chromium_headless_shell-<版號>` 之**上一層資料夾**(2026-12-30 實跑: 指向上一層可產圖,指向版本資料夾本身為 `E_BROWSER_MISSING`).
  4. 測試模擬頁面事件一律經 `wpw.setBrowserTypeForTest`(`test/tools/lib.mjs` 之 `withPageHook`),不替換 `chromium` 物件.
  5. 接線測試斷言替身確被呼叫、選項無 `channel`／`executablePath`／有頭、命令列恰一個 `--disable-features` 且為 `args` 最後一個元素並含 `AutofillAiWalletPrivatePasses`;替身發現選項要求系統瀏覽器或有頭時不真啟動(以拋錯代替).
  6. **關閉瀏覽器一律經 `src/closeBrowser.mjs` 之 `closeBrowser(browser, pid)`,失敗或逾時不改變該次結果**: 關閉之上限 10 秒(wsemi `pmTimeout`);失敗或逾時而瀏覽器仍連線者,以 wsemi `execProcessKillPid`(上限 5 秒)結束其主行程,兩段依序進行,故合計至多約 15 秒(README 須寫明兩段,不得只寫 10 秒);已斷線者其行程已結束,pid 可能已配給他人,不結束;本函數不拋錯,成功之圖照常回傳,失敗者仍為原錯誤.pid 於啟動後、開頁前以 CDP `SystemInfo.getProcessInfo` 取得(上限 5 秒,取不到為 `null`,不影響產圖).上限與作法同 w-html2png.
- 站點全集: 啟動點 1(`src/WGanttchart.mjs`);關閉點 1(同檔之 `finally`);測試端啟動 2(`test/unit-wganttchart.test.mjs` 之 `withGantt` 經 `wpw.launchChromium()`;`test/tools/lib.mjs` 之 `withPageHook` 經 `setBrowserTypeForTest` 之替身內 `next()`〔回傳後由 `useCdnLocal()` 之啟動後鉤子掛 CDN 本地路由,R-GANTT-CDN-02〕);皆為 headless shell.
- 盤點指令(命中須為 0;先以 w-playwright 之 `src/_pw.mjs` 確認指令有效):

```
rg -n --glob '*.{mjs,js}' --glob '!**/node_modules/**' --glob '!**/dist/**' "(from\s+|import\(\s*|require\(\s*)['\"\`]playwright(-core)?['\"\`/]" <套件根>
rg -n --glob '**/package.json' --glob '!**/node_modules/**' "\"playwright(-core)?\"\s*:" <套件根>
rg -n "wpw\.(launchChromium|launchChromiumPersistent)\(" src
```

  第三條應只有 1 處且括號內無 `channel`／`executablePath`／`headless: false`.規則 6: `rg -n "\.close\(|execProcessKillPid\(" src` 應只命中 `src/closeBrowser.mjs`(各 1 處).
- 測試: 規則 6 為 `test/unit-wganttchart-close.test.mjs`(假瀏覽器驗關閉失敗、逾時、只在仍連線時結束行程、結束不了仍返回、取不到 pid;真瀏覽器一案驗行程確已結束);其餘規則為 `test/unit-wganttchart-wpw.test.mjs`(「啟動選項含守門且只用受管 headless shell,並可經 next() 真啟動產圖」「啟動失敗時 reject(帶 code),且僅啟動一次」「輸入不合時不啟動」);`test/unit-wganttchart-load.test.mjs` 與 `test/unit-wganttchart.test.mjs` 之「rows 之 id 不可重複」「未攔截時可正常產出」亦經同一接縫.變異(單點改 `src` 之啟動點,三種皆被抓到): 改為直接以 `playwright-core` 啟動、改指定 `channel: 'chrome'`、改 `headless: false`.

## R-GANTT-BUILD-01 發布與建置機制:一律依 dspec,不自創

- 依據: dspec〈自有套件之發布與建置腳本〉(A 型,使用者 2026-11-02 裁示統一機制)、〈自有套件之npm發布範圍〉、〈自有套件之瀏覽器端取用與gh-pages〉.
- 規則:
  1. `script.txt`(使用者維護,agent 不改)與 `toolg/`:`addVersion`、`modifyReadme`、`cleanFolder`、`genDocsDist` 為一行呼叫 w-package-tools 同名函數;`gDistRollup.mjs` 以 `'./src'`、`'./dist'`,呼叫 `rollupFiles`(`fns: 'WGanttchart.mjs'`,`nameDistType: 'kebabCase'`,選項寫於本檔);**不另立**推導路徑、共用設定檔、包裝層.
  2. `w-playwright`(自有套件,精確釘 `playwright-core` 版本)為 Node 端執行期依賴,列為 `external`/`globals`(`'w-playwright': 'w-playwright'`,先例 w-hc2png 之外部化 w-html2png),不打包進 `dist`(打進來會繞開其精確釘版);`wsemi` 由 rollup 解析打入;vis-timeline 由 CDN 於頁面內載入,非 import.
  3. 不提供 `.npmignore`: 無外部執行檔,無單一資料夾 ≥ 10MB 之非程式碼資料;npm 包＝git 版控內容(`.gitignore` 保留 `CLAUDE*.md`,不排除 `sgud`).
  4. `dist/`、`docs/`(含 `docs/dist/`)隨先例入版控,由發布流程重建;不手改.
  5. `package.json` 之 `version` 由發布流程遞增,agent 不改;scripts 僅 `test`(`mocha --no-parallel "test/*.test.mjs" --timeout 180000`)與 `deploy`.
- 盤點指令: 主控之建置盤點工具(`inventory-build.mjs`);本地驗證見 state.md 之建置列.
