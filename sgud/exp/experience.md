# 累積經驗

本檔為執行工作時特有之累積經驗,留給後續之嘗試、執行與判斷,由agent自行編列、擴充與維護.過長時抽出舊者為`experience_<年月日>.md`,並於本檔註明何時抽出.

## 測試

1. **被測函式自行啟動瀏覽器(`wpw.launchChromium()`)、對外無 opt 時,模擬網路失敗用掛鉤,不改 src**:`test/tools/lib.mjs` 之 `withPageHook(hook, fn)` 以 w-playwright 之 `setBrowserTypeForTest({ launch: async (o, next) => … })` 設替身,於其中 `let browser = await next()`(`next()` 以合併後選項走真 Playwright)取得真瀏覽器,再包裝其 `newPage` 先對每個頁面執行 `hook(page)`(如 `page.route(/cdn\.jsdelivr\.net/, r => r.abort('namenotresolved'))`),`finally` 呼叫還原函數.src 與測試匯入同一份 `w-playwright` 模組實例(皆解析於本套件 `node_modules`),故替身有效;掛鉤沒生效時,依賴它的測試會因函式正常產圖而紅(不會假綠).2026-11-13 前此處包裝的是共用之 `playwright` `chromium` 物件(已移除該依賴,不得再直接匯入).
2. **只攔樣式表(`.css`)、不攔腳本**時,輸出與正常位元組相同(`vis-timeline@7.7.3` 之 standalone 腳本已內含樣式),**不是**「無聲走樣」——曾誤以此為前提而把樣式失敗也當載入失敗,實測推翻;只攔腳本時頁面無 `vis`,原型以 15 秒元素等待逾時(訊息不指明原因)收場.攔截回 HTTP 404/5xx 之腳本時,Chromium 另報 `net::ERR_ABORTED` 之 `requestfailed`,訊息須以 HTTP 狀態碼為準.
3. **以「不開頁面」驗證檢測先於副作用**:用 `withPageHook` 計頁面數,斷言為 0;不要用計時斷言(`Date.now()` 差)——負載下會漂移.
4. 變異試驗之作法:在 `./tmp/` 建 `src` + `test` 副本(專案根之 `node_modules` 會被上層解析找到,不需連結),對副本單點改字串,以 `--grep` 只跑對應測試,斷言「有紅」;`MUTATION-NOT-APPLIED`(字串沒替換到)須視為腳本錯誤而非「被殺」.

5. **升 `pixelmatch` 大版本時,先看標準圖與新圖是否位元相同,再談度量差異**(2026-11-09 升 7.2.0 → 8.0.0):8 之色差度量由 YIQ 改為 OKLab HyAB,敏感處在近黑區明度與飽和色色偏,且無選項可還原 7.本套件產出之圖不透明、位元組穩定(同輸入三次產圖與 `gantt.png` 逐位元組相同),故新舊度量計數皆 0,不需重產;若日後標準圖增加(深色、飽和色票)才可能出現「僅度量之差」,屆時先以暫裝舊版對照(`npm i --no-save pixelmatch7@npm:pixelmatch@7.2.0`)分類,再依 R-GANTT-TEST-01 第 4 條處理.
6. **`npm install <套件>` 會順帶同步 `package-lock.json` 頂層 `version` 至 `package.json`,並使 `package.json` 末尾多一個換行**:本套件之 lock 版號原落後 `package.json`,升依賴後 diff 出現與依賴無關之版號行;不屬本次改動時應還原該兩行與末尾換行,免得被誤認為改了版號.

7. **啟動點遷移之「修前紅」不必啟動任何瀏覽器**(2026-11-13 遷移至 w-playwright):先裝 w-playwright(src 暫不改),新接線測試對舊 src 執行時設 `PLAYWRIGHT_BROWSERS_PATH` 指向空資料夾(`./tmp/pm-gnt/empty-browsers`),舊 src 之 `chromium.launch()` 因受管瀏覽器缺檔當場失敗,不起任何行程;測試因「替身 0 次被呼叫」而紅(2 敗),修後綠.此環境變數須在行程啟動前設(Playwright 於載入時決定目錄),`quiet-run` 會繼承.
8. **接線測試的替身自行把關,避免「選項錯了反而真起系統 Chrome」**:替身 `launch(o, next)` 先檢 `o.channel`、`o.executablePath`、`o.headless === false`,任一不符即拋錯而不呼叫 `next()`,再由後續斷言判紅;如此日後有人把啟動點改成 `channel: 'chrome'` 時,測試是紅而不是真啟動 Chrome(此單點變異改於 `./tmp/pm-gnt/mut/` 副本,三種:繞過 w-playwright、`channel: 'chrome'`、`headless: false`,皆紅,且變異當下沒有任何瀏覽器被啟動).
9. **`npm install`／`npm uninstall` 再次使 `package-lock.json` 頂層 `version` 由 1.0.9 跳到 1.0.10 並使 `package.json` 末尾多換行**(同第 6 點):遷移後須還原 lock 該兩行(`"version"` 兩處)與 `package.json` 末尾換行,`git diff` 只留依賴行.

10. **測試不連外部 CDN 之接線(2026-11-25,R-GANTT-CDN-02;①③⑦所述之 `nextRouted` 接線與「替身是否直接 `next()`」之盤點已於 2026-11-26 改為啟動後鉤子,見第 11 點;②中「漏接時 `isRouted` 不會被呼叫」僅指舊 `nextRouted` 內之斷言,原用之供應次數比對已於 2026-12-25 改為只看有無,見第 22 點;④⑤⑥仍適用)**: ①`wpw.setBrowserTypeForTest` 之替身為**堆疊**,生效者為堆疊頂,替身內之 `next()` 直達真 BrowserType、不經下層替身——自設替身者(`withPageHook`、接線測試首案)取代基底替身,各自須以 `nextRouted(next)` 取得瀏覽器,只在載入時裝一個基底替身會漏接;②以「清單內每個網址皆由本地副本供應」證明各啟動路徑已接線,比只斷言 `isRouted` 強(漏接時 `isRouted` 不會被呼叫);③盤點「替身是否直接 `next()`」須先去除註解與字串字面值再比對(測試標題與註解內之「`next()`」字樣會誤報);④故障模擬之 `page.route`(abort、fulfill)於頁面層註冊、先於 context 層之本地路由執行,且其攔截之網址在清單內,故不被記為違規,不必改任何載入測試之斷言;⑤清單之 CSS 無相對 `url()`(vis-timeline 之 standalone 腳本已內含樣式與圖),閉包只有 2 檔;⑥「違規使測試失敗」須在 mocha 層級證明(每案違規斷言為 `close()` 拋錯之備援,變異拿掉它會存活):於測試內另起 mocha 子行程(`spawnSync` + `windowsHide`,`W_CDN_OFFLINE=1`,工作目錄同本行程以共用快取)跑臨時夾具(寫於 `test/_tmp/cdn-guard/`,結束即刪),斷言「關閉之錯誤被吞者於 after each 掛鉤失敗」;子行程之 mocha 輸出不含錯誤 `code`,斷言以固定詞彙訊息與外部網址為準;⑦`nextRouted` 內掛路由失敗時,w-playwright 會把替身內之拋錯改寫為 `E_LAUNCH`(原因被隱藏)且已啟動之瀏覽器不會自動關閉(使 mocha 不結束),故先 `console.error` 原因、關閉瀏覽器再拋.
11. **路由接線改用 w-playwright 之啟動後鉤子(2026-11-26,取代第 10 點①⑦之 `nextRouted`)**: ①`wpw.onBrowserCreated((t) => cdn.routeBrowser(t))` 套在最終回傳給呼叫端之瀏覽器上,與 `setBrowserTypeForTest`(替換)正交,替身內直接 `next()` 即可,不必各自包路由;②鉤子之路由包裝在替身之 `newPage` 包裝**外層**(`routeBrowser` 取當時之 `browser.newPage` 再包一層),`hook(page)` 於其內層、先於 context 層路由之掛上,但 `page.route` 為頁面層、先於 context 層路由,故障模擬照常生效(載入測試不必改);③**量測「鉤子是否在」不需啟動真瀏覽器**:以替身回傳只有 `close` 之假物件,鉤子在則 `routeBrowser` 拋 `E_CDN_ARG`、w-playwright 先 `close()` 該物件再 reject `E_LAUNCH_HOOK`,不在則原樣回傳(`unit-wganttchart-cdn.test.mjs` 之 `probeHook`);④「`after` 已還原」須由**無登記之後續 describe** 量測(同檔末列),其前提(前列量到鉤子生效)須另行斷言,否則單獨 `--grep` 只跑該案會空轉通過;⑤鉤子失敗之 `E_LAUNCH_HOOK` 不帶原因(原因只交 `funLog`),`nextRouted` 之 `console.error` 診斷因此不再有;⑥鉤子之回傳假物件限制:替身若回傳非 Playwright 物件,啟動即 reject `E_LAUNCH_HOOK`——本庫之假替身只拋錯不回傳,故不受影響(`probeHook` 為刻意例外,以此為量測訊號);故障模擬之 `hook(page)` 須用頁面層路由,context 層路由會被後掛之本地路由吞掉;⑦變異於鏡像根(複製 `src`、`test`,只複製檔案)跑,環境同斷網驗收(`W_CDN_OFFLINE=1` ＋ 預載 `offlineBlocker.mjs` 之 file: 網址),mocha 加 `--exit`,錨點須恰 1 次;「掛空鉤子」之變異使靜態盤點仍綠,只有動態案抓得到,故動態案不可省.
12. **斷網驗收之作法**: 一次性預載模組(現為 `test/tools/offlineBlocker.mjs`)包 `wpw.launchChromium`、對 Chromium 加 `--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost , EXCLUDE 127.0.0.1`,並使全域 `fetch` 拒外部;以 `NODE_OPTIONS=--import=file:///…` 預載(路徑含中文時以 file: 網址)後跑全套,不必真的斷網、不影響同機他人.修前(HEAD)於此環境 11 案紅、修後 28 案全綠且攔截 0 筆.注意 `W_CDN_OFFLINE=1` 與預載模組缺一不可: 前者證明不下載,後者證明頁面不外連.
13. **本地副本供應 ＝ 直連 CDN 之產圖**: 以本地副本(`fulfill`,`content-type` 依副檔名)與直連 CDN 各產一次,兩者與 `test/pics/gantt.png` 三者逐位元組相同(sha256 `580ecfdc…`),故接線不動標準圖.

14. **「把日期處理改用函式庫」先看那段碼在哪裡執行**(2026-12-04):盤查列出之 `buildHtml.mjs` 日期處理是 HTML 樣板字串內之頁面腳本,Node 端之函式庫進不去;改寫必然改變輸出 HTML.傳入值之型別要自繪圖庫原始碼與實測確認(`format.majorLabels` 收到的是 moment 物件,不是 Date),取 `rg -o 'key:"getLabelMajor".{0,300}'` 即可,勿整行輸出單行壓縮檔.
15. **頁面腳本之多時區驗證用分頁之 `timezoneId`**:`browser.newPage({ timezoneId })` 並在頁內斷言 `new Date(2026, 0, 1).getTimezoneOffset()`(Node 子行程之 `env.TZ` 只管 Node 端).一個瀏覽器逐時區開分頁即可.改以 UTC 解讀前,有日光節約之時區與標準圖差 135 像素(橫條與格線位置差 1 小時).標準圖比對度量抓不到「台北主機上改為寫死 +8 偏移」這類改寫,須靠多時區案.
16. **驗「打包檔之行為未變」不必開瀏覽器**:以 `wpw.setBrowserTypeForTest` 之替身回傳假瀏覽器(`newPage().setContent(html)` 記下 html 後拋錯),分別對舊、新 `dist` 呼叫同一批輸入,比對送給頁面之 HTML 與拒絕訊息;打包檔之 `w-playwright` 須與替身是同一份模組實例(以 `createRequire(打包檔路徑)` 取得).
17. **以探測腳本截 vis-timeline 之圖,要等橫條「可見」而非「已掛上」**:初次繪製完成前整個時間軸為隱藏,`waitFor({ state: 'attached' })` 後立刻截圖得到全白圖,像素差十幾萬,易誤判為「改動使版面全變」.DOM 量測(位置、文字)不受影響.看到異常大之像素差先把圖打開看.
18. **時區測試要含「年末起之短軸」**:只有季首起迄之長軸時,標籤函數寫死 +14 偏移、或只把 `start` 改以 UTC 解析都照樣全綠(前者仍落在同月,後者偏差不到 4 px).(外審指出)
19. **vis-timeline 之字串日期以本地時間解析,`options.moment` 不影響之**(2026-12-04):其 `convert(字串, 'Date')` 走全域之 `moment(字串)`;只設 `options.moment` 為 UTC 只改刻度,橫條與軸起迄仍依本地.要 UTC 須傳 `new Date('YYYY-MM-DD')`.
20. **「不隨時區」要以「與 UTC 量測值完全相同」斷言**:半套改法(如只有 `min` 仍傳字串)在長軸上只差 0.4 px,日期比例之容差抓不到;同一瀏覽器、相同毫秒值之版面量測是決定性的,`deepStrictEqual` 不會偶發(連跑 8 次).
21. **多錯例之修前紅要逐一分開**:一案內依序斷言,前面的資料組先紅就看不到後面的錯例;於鏡像根只留「UTC＋該時區」與該時區自己的資料組再各跑一次.
22. **不以請求次數證明接線**(2026-12-25): 原以「供應總次數等於清單數」斷言,瀏覽器升至 Chromium 161 後三案必紅(`3 !== 2`),而產品與接線皆未變——該版對以 `page.setContent` 開啟而同時有外部樣式表與外部腳本之頁面,樣式表請求兩次(本庫三條啟動路徑各得樣式表 2 次、腳本 1 次;Chromium 159 為各 1 次).改為比對「供應過之網址去重後等於清單」並加「無違規」(R-GANTT-CDN-02 規則 8).兩者缺一不可:清單內之網址被中止時不記違規,只有網址比對抓得到;多出清單外網址時網址比對仍相等,只有違規斷言抓得到.
23. **A 案一紅,B、C 就沒跑**: 每案違規斷言在 `afterEach`,它一失敗 mocha 即略過同 describe 之其餘案,故「三案皆紅」須以 `--grep` 逐案單跑才算證明.
24. **不安裝、不建目錄連結而預跑新版相依**: 測試複本以 `module.registerHooks` 之解析掛鉤把 `w-playwright` 導向新版原始碼,經 `NODE_OPTIONS=--import=` 載入,測試內另起之 mocha 子行程亦繼承.CJS 之 `require.resolve` 不採掛鉤改寫之 `parentURL`(Node 26 實測),須回傳 `createRequire(<解析起點>/package.json).resolve(名稱)` 之網址並 `shortCircuit`.以 `wpw.getPlaywrightInfo().coreVersion` 確認真的換版.
25. **逾時之案先分段計時,再判是否為改動所致**(2026-12-25): 「各時區經 WGanttchart」一案於機器忙時兩次逾 180 秒.以改前、改後之測試碼於同一時段交錯各跑,分記「啟動後至關閉前」與「關閉」:8 個瀏覽器之前者合計皆為 16～23 秒,後者合計 8～136 秒,與測試碼新舊無關,六次皆通過斷言,故是關閉瀏覽器受機器負載影響,不是行為錯誤.
26. **以假瀏覽器驗輸入之處置,不必開頁**(2026-12-30): `test/tools/lib.mjs` 之 `withFakeBrowser(makeFake().browser, fn)` 取得送入頁面之 HTML、啟動次數與呼叫次序,「不啟動即拒」「呼叫後改動不影響該次」等案各在數毫秒內完成.它比真瀏覽器少了繪圖、請求與行程,故 `id` 之漏列、圖高、關閉後行程是否結束各另有一案走真瀏覽器.期望之 HTML 若取自 `buildHtml()` 本身,只驗得出入口層之差異,驗不出 `buildHtml()` 之錯誤,後者靠真瀏覽器之案.
27. **會漏列而不報錯者,只看有無拋錯看不出來**(2026-12-30): 以各種 `id` 重現時,`constructor` 等名稱為逾時,`__ungrouped__`、`__background__` 卻正常回傳圖,圖高與少一列者相同.故「列數相符」要逐列斷言,不以「有產出 PNG」為準.
28. **圖高上限要實測,不沿用一般說法**(2026-12-30): 外審推測圖高逾 16384 px 即失敗或空白,實測 16408～48302 px(219～650 列)皆完整;真正之限制是瀏覽器之記憶體(52002 px 時單一行程逾 1 GB).量法: 每列橫條放在圖中央,取一條垂直線數色段,列數、間距與末段位置三者皆符才算完整;經記憶體上限工具由小到大執行.同一列數曾有兩次停滯(一次逾 60 秒,一次截圖 10 秒逾時),重跑三次皆 1～2.2 秒完成,為機器忙所致,單次失敗不可當成上限.首列與第 2 列之間距(70 px)小於其後各列(74 px),是 `margin.axis` 與 `margin.item` 不同所致,等距之斷言自第 2 列起.
29. **關閉逾時以假時鐘測**(2026-12-30): `closeBrowser()` 之 10 秒與 5 秒上限以 `node:test` 之 `mock.timers`(只換 `setTimeout`)推進,斷言 9999 ms 時未返回、10000 ms 時返回;「已返回否」以數輪 `setImmediate` 判定.結束行程之對象用自起之 `node` 替身行程,不用真瀏覽器,只留一案驗真瀏覽器之主行程確已結束.
30. **mocha 之 `--grep` 經 `quiet-run` 傳遞時不另加引號**(2026-12-30): 它自己會為含 `|` 之引數加引號,再加一層者引號成為樣式之一部分,首尾兩個樣式一案都不命中而沒有訊息;修前紅之結果須核對案數,不只看有紅.
31. **斷言「沒有結束某行程」不能只看該行程當下還在不在**(2026-12-30): 結束指令生效與 `exit` 事件送達都要一段時間,誤結束者於斷言當下仍像還在,案照樣綠(機械變異把關閉上限改為無效值時即如此存活).改以 `mock.method(cp, 'spawn')` 記錄有無起結束指令(仍照常執行),替身行程須在掛上記錄之前先起好,以免被計入.

## 環境與工具

1. `quiet-run` 以 cmd 執行指令,`./node_modules/.bin/jsdoc` 之類路徑形式不可用(報「'.' 不是內部或外部命令」);改 `npx jsdoc -c .jsdoc`、`npx eslint ...`.
2. Git Bash 之 `tar -xzf C:/...` 會把 `C:` 當成遠端主機,須加 `--force-local`.
3. 排測試鎖可能等很久(他套件的 e2e 獨佔):前景或有時限的背景指令會把排鎖等待算進逾時而被殺,隊位隨之作廢;改以 `nohup node quiet-run.mjs --lock --timeout 14000 -- ...` 長時限排隊,並把同一輪要跑的驗證併入單一腳本(一次取鎖).腳本內容於取得鎖、node 啟動時才讀入,排隊期間仍可修改.
4. `npm pack` 之 tarball 含 `docs/`(約 34 檔,含字型)與 `docs/dist/`,整包不到 1MB,不需 `.npmignore`.
5. **不要對 `dist/*.umd.js`（單行壓縮檔）直接 `rg`／Grep 看行內容**:整個檔案是一行,命中即傾印整份;改用 `rg -o "require\([^)]*\)"` 或 `--max-columns`.建置驗證時先把 `dist` 備份至 `./tmp/`,實跑 `toolg/gDistRollup.mjs`(會清空 `dist` 後重產)、檢查、煙霧測試後再複製還原,避免把發布流程才該重建之產物混入本輪改動.

## 與原實作之差異(承接時審計所得)

1. `cls` 未給時,原實作為 `bar-blue`(淡彩色票之一,已刻意不提供);本套件改為 azure.`cls` 給了但查無時,原實作為 `bar-<未定義>`(引擎預設色),本套件改為 azure.兩者皆為有意之行為變更,但「其餘輸出位元組相同」之敘述對「未給 cls」之列不成立.
3. 原實作對下列輸入**無聲產出壞圖或以不明原因逾時**(實跑):橫條 `end` 早於 `start`(橫條縮成一條細線)、`axisEnd` 不晚於 `axisStart`(時間軸亂掉、橫條被裁)皆回傳 PNG 而不報錯;`id` 重複在頁面內出錯,以 15 秒元素等待逾時收場;全部列落在時間軸範圍外同為 15 秒逾時.前三者已於入口檢測拒絕(R-GANTT-API-01);最後一者仍為逾時(已知限制).
4. 原實作之橫條另有 `font-size: 14px`、`.vis-item-overflow { overflow: visible }`、`.vis-item-content { padding }` 與各色票之文字色;橫條無文字後這些對輸出無影響(以同資料、cls 明給實跑原實作與本套件,位元組相同為證).
