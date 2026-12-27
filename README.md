# MyZilla

個人瀏覽回顧：全部既有歷史、網站排行、可搜尋的造訪紀錄，以及啟用擴充功能後累積的估計前景時間。原始歷史保留在自己的伺服器，不會公開或送入 Infovore。

目前部署：**https://myzilla.observe.tw** 經 Cloudflare Tunnel 連至 Docker 容器中的主服務。

## 個人入口

首頁整合我的網址、網摘、生活分類、多站搜尋、MyURL、電影與心情；瀏覽回顧在 `/dashboard.html`。2026-11 起改用新的設計系統（`src/ui/app.css`），支援淺色與深色，四個頁面共用同一個外框：桌面是左側分組導覽，960 px 以下是底部分頁列加選單，未登入時只有頂列。保留與拿掉的功能見 [功能去留表](docs/design-review/features.md)，舊站概念對照見 [舊站概念對照](docs/legacy-features.md)，設計評審流程與分數見 [設計評審](docs/design-review/results/README.md)。

## 個人洞察

總覽優先顯示具體內容線索。洞察頁分成主題、探索路徑、長期線索與網站統計，和前一期的比較、一起出現的主題從主題頁打開。每項可查看原始頁面依據；主題可更名、標記工作需要或排除。個人洞察只在私人伺服器分析標題與網址，不會把資料送到外部 AI。詳見 [分析方法與範圍](docs/personal-insights.md)。

首頁與總覽最上方另有 AI 週回顧，站主帳號預設開啟。每天 08:00 若有新紀錄，排程經設定的 AI 閘道（`sky-fast` 分類、`sky-quality` 解讀，需在 `.env` 設 `MYZILLA_LLM_BASE_URL` 與 `MYZILLA_LLM_API_KEY`）整理擁有者最後一次造訪往前 7 天的紀錄，寫出重點、觀察與值得繼續的線索，並附可展開的依據。這會把頁面標題與網址、瀏覽時段、主題統計，以及更早看過同一頁的月份送到外部模型，只處理擁有者帳號，可在「匯入與設定」關閉。詳見 [AI 週回顧](docs/ai-digest.md)。

## 回顧介面

瀏覽紀錄分成四頁：「總覽」（統計、常訪網站、最近頁面）、「歷史」（全量搜尋與分頁）、「洞察」（主題、探索路徑、長期線索、網站統計）及「停留時間」（所選期間摘要與歷史停留推估）。搜尋歷史時同一個網址只列一次並附造訪次數，也可以切回逐筆造訪。登入、資料來源與擴充功能操作集中在「匯入與設定」。

日期範圍、排行依據、搜尋與分頁位置保存在網址，跨頁、重新整理與瀏覽器上一頁都可保留狀態；網址不包含金鑰。停留時間頁提供相鄰造訪的歷史停留推估，可選小於 1／3 分鐘門檻，逐網址查詢；與擴充功能前景時間分開，不代表實際閱讀時長。

## 架構

採用與 urtube 對應的主服務、匯入、資料層與回顧呈現分工，附容器建置、CI 與一致性備份。分層、部署狀態及尚未移植的產品功能見 [架構說明](docs/architecture.md)。

## 帳號、興趣與朋友

從「帳號與朋友」以原始金鑰建立擁有者帳號，或使用邀請碼建立獨立私人帳號。可修正網站興趣分類、送出朋友邀請、雙方同意後比較分類分布，並主動產生可撤銷的限時摘要連結。也可在帳號設定連結 Google，之後用 Google 登入同一私人空間。詳見 [帳號與分享說明](docs/accounts-and-sharing.md)。

## 啟動

需要 Node.js 24+、npm、Python 3。

```bash
npm ci
cp .env.example .env
# 在 .env 設定隨機 MYZILLA_TOKEN，至少 32 字元；不要提交金鑰。
npm run build
npm start
```

資料庫預設 `data/myzilla.sqlite`，金鑰透過 `Authorization: Bearer …` 驗證。公開網站提供登入介面、擴充功能下載、健康檢查與使用者主動建立的限時摘要分享；`/api/*` 一律驗證身分。搜尋引擎只會看到首頁產品介紹與使用說明：`/sitemap.xml` 僅列這兩頁並各自 canonical，`/robots.txt` 排除 `/api/` 與 `/auth/`，瀏覽回顧與帳號頁標記 noindex；私人內容的可見性規則不因 SEO 改變。開發介面可另跑 `npm run dev`。

匿名探測請用 `GET /healthz`，服務可回應時回傳 HTTP 200 和 `{"ok":true}`。既有 `/health` 另含版本資訊，常態監測仍使用這個路徑。`/api/health` 沒有對應的路由，匿名請求會被 `/api/*` 的身分驗證攔下。這些探測無法確認資料匯入進度。

主服務以 Docker 執行。使用者層級的 systemd 分別以 `myzilla-digest.timer` 和 `myzilla-health-monitor.timer` 排程 AI 週回顧與健康監測。正式 `.env` 與 `data/client-token` 權限為 0600，均不納入 Git。請透過自己的 SSH 連線取用金鑰，然後貼入網站或擴充功能。主機只在 loopback 發布容器連接埠，外部走既有 tunnel。

## 全量匯入：Brave、Arc、Chrome、Dia、Zen 的所有設定檔

原生工具直接讀取 Chromium `History` 或 Firefox／Zen `places.sqlite` 的每一筆造訪，不設日期或總筆數上限，不略過非 HTTP 紀錄。每個設定檔各跑一次，保留固定 browser／profile／device 名稱。先取得一致的 SQLite 快照（包含 WAL 已提交資料）；來源以唯讀交易開啟，不修改瀏覽器資料庫。

```bash
python3 scripts/import_history.py \
  --db /path/to/snapshot/History \
  --browser Brave --profile Default --device Sky-Mac \
  --token-file /private/path/myzilla-token
```

Zen 改用 `--db /path/to/places.sqlite --browser Zen`。`--inspect` 只計數；再次執行會從 checkpoint 續傳；`--restart` 全量重送並由伺服器去重。空資料庫回報 0 筆完成。每批明列 accepted、inserted、duplicates、rejected；拒收資料會留下明細並停止，避免跳過來源列。詳細格式見 [匯入契約](docs/import-contract.md)。

每筆原始 visit ID 保留於 `sourceVisitId`，資料主鍵為 `(deviceId, id)`；來源 ID 由固定 device／browser／profile 名稱決定。設定檔重建導致 ID 重新使用時，請給新設定檔不同名稱。原始時間由微秒換算為 Unix 毫秒，原始 transition 值以字串保存。

## 新瀏覽紀錄與前景時間

`npm run build` 產生：

- `dist/chromium/`：Brave、Chrome、Arc、Dia 等 Chromium 桌面瀏覽器，核心版本至少 120。
- `dist/firefox/`：Firefox／Zen 桌面版，Firefox 核心至少 140。
- 網站 `/downloads/` 提供兩種 ZIP 與原生匯入 CLI。

Chromium：開啟該瀏覽器的擴充功能管理頁、開啟開發人員模式，選「載入未封裝項目」，指定解壓後含 `manifest.json` 的目錄。

Zen／Firefox：開啟 `about:debugging#/runtime/this-firefox`，選「暫時載入附加元件」，指定 `dist/firefox/manifest.json`。此原型尚未 Mozilla 簽署，暫時安裝會在瀏覽器重新啟動後移除，需要重新載入。正式長期安裝需要另做簽署發佈。

每個瀏覽器、每個設定檔都必須個別安裝。點工具列 MyZilla，填寫伺服器網址、金鑰、瀏覽器／設定檔／裝置名稱，授權連線，按「開始記錄」。預設不記錄，不在無痕視窗執行。伺服器選用 HTTPS，本機測試可使用 loopback HTTP。記錄到 IndexedDB 後分批同步，離線自動保留佇列。

原生匯入已完成的設定檔，擴充功能只需開始記錄新的活動；不要再按「匯入本設定檔全部歷史」，以免用另一個來源 ID 重複匯入相同歷史。擴充功能的全量匯入按鈕適用於未做原生匯入的設定檔，進度會持久化，背景逐批完成。

「暫停記錄」停止新的活動收集；已排程的匯入與待同步資料仍會送出。第一版沒有自動刪除本機／伺服器歷史，瀏覽器端刪除歷史也不會刪除先前匯入的伺服器資料。

## 統計語意

- 原始歷史僅保存造訪時間；停留推估於查詢時計算，不寫回原始事件。
- 前景時間根據分頁、視窗焦點、閒置事件和 30 秒觀測計算；60 秒閒置後停止，超過 45 秒的觀測空白捨棄，避免休眠／重啟灌水。這是保守估計，可能低估，不代表實際閱讀。
- 歷史查詢預設「全部」，每頁 200 筆，可連續翻頁；搜尋涵蓋整個所選期間，沒有總筆數截斷。其他日期範圍依檢視端本機時區。
- 多裝置同時使用的前景時間相加，不代表一個人的互斥時間線。
- 所有網址與標題原樣保留（NULL 以空字串呈現），非 HTTP 或含帳密的網址不呈現可點擊連結。頁面文字經 HTML escape，沒有第三方分析或遠端字型請求。

## 驗證

```bash
npm test
npm run test:importer
npm run test:browser
npm run test:community
npm run test:portal
npm run test:seo
npm run test:google
npm run test:insights
npm run test:usability
npm run lint:firefox
npm run test:firefox
```

實際測試結果與正式資料對帳見 [驗證紀錄](docs/verification.md)。若要以已安裝的 Zen 執行相同測試，可使用 `ZEN_BINARY=/path/to/zen npm run test:firefox`。

瀏覽器測試先安裝 Playwright Chromium／Firefox：`npx playwright install chromium firefox`。測試使用記憶體或獨立暫存資料庫，絕不重建正式 DB。

一次性匯入觀測的 `myzilla-monitor.timer` 曾每分鐘檢查 HTTPS、匿名 401、驗證後 API 與來源筆數，直到 **2026-09-27 11:00 Asia/Taipei**。最新結果在 `data/monitor/latest.json`，歷次結果在 `data/monitor/checks.jsonl`；只記錄統計，不記錄網址。這是健康監測，不代表已對所有瀏覽器安裝持續擷取功能。

### 獨立常態健康監測

上述 monitor 是有截止日的一次性匯入觀測；到期後保留停止，不延長。另提供不會到期自停的 `scripts/health_monitor.py` 與獨立的 `deploy/myzilla-health-monitor.{service,timer}`，timer 每分鐘探測公開 HTTPS `/health` 的 `ok: true`、匿名與刻意無效的 token 存取 `/api/sources` 都必須回 401。重導向、403、網路逾時與錯誤健康內容都視為失敗。它不讀正式 token、瀏覽紀錄或私人 API 回應內容，也不呼叫模型或發送通知；不驗證授權後 API 或匯入是否持續更新。

```bash
# 手動探測，結果僅含時間、狀態碼與成功／失敗，不使用 .env
python3 scripts/health_monitor.py
# 只讀取已保存結果，預設最長 300 秒，可按監測頻率調整
python3 scripts/health_monitor.py --check-freshness --max-age-seconds 300
# 隔離測試，不接觸正式資料
python3 -m unittest discover -s tests -p 'health_monitor_test.py'
```

探測原子寫入 `data/health-monitor/latest.json`（0600），不覆寫舊 monitor 結果；成功 exit 0，失敗 exit 1。freshness 檢查不發網路請求，缺檔、無效結果、未來時間、過期或最近探測失敗都 exit 1；`--max-age-seconds` 是保存結果的新鮮度，與瀏覽紀錄／匯入新鮮度無關。可用 `--base-url`、`--timeout-seconds` 與 `--output` 指定 HTTPS origin、單次請求逾時（預設 10 秒）及獨立輸出位置；隔離測試允許 loopback HTTP。腳本不讀取既有 Cookie 或登入設定。

常態監測使用 `myzilla-health-monitor.timer`，勿重啟舊 `myzilla-monitor.timer`。常態 unit 不載入 `.env`，單次最多 45 秒；執行結果會出現在該 service journal。需由獨立的排程／監測端定期執行 freshness 檢查，才能偵測 timer 停止更新；腳本本身沒有通知傳輸。

## 範圍與後續

目前支援邀請制多帳號、網站規則分類、雙方同意的朋友配對及摘要分享。已支援 Google 帳號連結與登入；朋友配對仍用規則分類，外部 AI 只用於擁有者的 [AI 週回顧](docs/ai-digest.md)；尚無公開陌生人配對或策展投遞箱。Infovore 整合評估見 [摘要來源設計](docs/infovore-summary.md)。

## 操作與說明

產品內的 [使用說明](https://myzilla.observe.tw/help.html) 可搜尋登入、匯入、洞察、停留推估及分享範圍。十項易用性原則的逐項問題與驗證紀錄見 [易用性檢查表](docs/usability-audit.md)。

- 收藏刪除後 10 分鐘內，可從通知或「備份與還原 → 最近刪除的收藏」復原；原分享連結永久失效。新增 `portal_trash` 為附加資料表，不重建原始歷史。
- JSON 收藏匯入先預覽更新與朋友可見筆數，可停止並重送。此功能不取代瀏覽器歷史匯入工具。
- 五個洞察面向獨立分頁；日期或搜尋條件改變時重置頁碼。
- 未儲存表單離開前確認；登入過期可在原畫面使用同一帳號重新驗證，保留輸入。密碼不另存為草稿。
- 按 `/` 聚焦目前搜尋欄；長頁提供回到頂部；錯誤可重試並保留輸入。

需要隔離預覽前端時，可用 `npx vite build --outDir data/usability-preview`，測試服務設定 `MYZILLA_WEB_ROOT=./data/usability-preview`。正式服務仍預設 `dist/web`；測試 DB 必須另外指定，不能使用正式 DB。

## 從瀏覽到主題選集

首頁整合關注線索、待整理與選集。從歷史、洞察、時間推估或舊收藏挑選連結，加入選集、編排並寫下推薦理由；可邀朋友共同編輯，再預覽及發布可撤銷的分享快照。擴充功能 0.2.0 也能手動挑選開啟的分頁送入待整理。[完整操作與權限](docs/curation.md)。
