# 設計評審截圖清單

每次都照這份清單截圖，ID 與 `tools/states.mjs` 一致。每個狀態截兩張：

| 尺寸 | 視窗 | 像素比 | 截圖高度 |
|---|---|---|---|
| `desktop` | 1440 × 900 | 1 | 從頁首起，最多 2400 px |
| `mobile` | 390 × 844（觸控） | 2 | 從頁首起，最多 1688 CSS px |

固定條件：

- **資料全部是合成的**：`tools/seed.mjs` 透過公開 API 在暫存資料庫建立虛構使用者「林小晴」（約 3,600 筆造訪、12 筆網址、電影、心情、搜尋記錄、短網址、待整理、3 份選集）、朋友「陳美玲」、一位待接受邀請的「王大偉」，以及沒有任何資料的「新朋友」帳號。不讀 `/srv/myzilla/data` 或任何真實瀏覽紀錄。
- 瀏覽器時鐘固定在 2026-11-12 22:30（Asia/Taipei）；減少動態效果。
- 頁面發出的外部請求一律在瀏覽器內攔截：favicon 回傳無圖示（顯示字母），AI 週回顧用 `states.mjs` 的虛構內容，Google 登入只回報「已啟用」。
- 會寫入資料的狀態（刪除、匯入、建立連結與金鑰）由攔截器回應成功，不改動共用資料庫。

## 頁面與狀態

擁有者、共同編輯者、唯讀朋友、全新帳號和未登入都有對應狀態。每個 ID 的操作步驟寫在 `tools/states.mjs`。

| 介面 | 位置 | 狀態（ID） |
|---|---|---|
| 入口與登入 | / | 未登入 `entry-signed-out`<br>未登入，深色 `entry-signed-out-dark`<br>展開既有存取金鑰 `entry-key-open`<br>金鑰錯誤 `entry-key-rejected` |
| 今天 | /#home | 有資料 `home`<br>深色 `home-dark`<br>AI 週回顧已關閉 `home-digest-off`<br>全新帳號 `home-empty`<br>載入中 `home-loading`<br>載入失敗 `home-error`<br>手機選單（只有手機） `menu-open` |
| 我的網址 | /#bookmark | 有資料 `bookmarks`<br>深色 `bookmarks-dark`<br>還沒有收藏 `bookmarks-empty`<br>搜尋無結果 `bookmarks-no-results`<br>更多動作選單 `bookmark-menu`<br>新增 `bookmark-editor`<br>欄位錯誤 `bookmark-field-error`<br>放棄未儲存內容 `bookmark-discard`<br>建立分享連結 `bookmark-share`<br>連結已建立 `bookmark-share-created`<br>刪除確認 `bookmark-delete-confirm`<br>刪除後復原 `bookmark-delete-undo`<br>送出時登入過期 `session-expired` |
| 我的網摘、電影、心情 | /#article、/#movie、/#mood | 網摘 `articles`<br>電影 `movies`<br>朋友分享的電影 `friend-links`<br>新增電影 `movie-editor`<br>朋友觀影概況 `movie-summary`<br>心情 `moods`<br>新增心情 `mood-editor` |
| 待整理 | /#inbox | 有資料 `inbox`<br>已選取 `inbox-selected`<br>已略過 `inbox-dismissed`<br>沒有項目 `inbox-empty`<br>加入連結 `inbox-add`<br>從主題挑選頁面 `topic-pages`<br>加入待整理或選集 `capture-dialog` |
| 主題選集 | /#collections | 清單 `collections`<br>清單，深色 `collections-dark`<br>還沒有選集 `collections-empty`<br>朋友分享 `collections-friends`<br>已封存 `collections-archived`<br>內容，建立者 `collection-detail`<br>內容，共同編輯者 `collection-editor`<br>內容，只能閱讀的朋友 `collection-reader`<br>建立選集 `collection-new`<br>預覽與分享 `collection-share` |
| 搜尋紀錄、短網址、線上使用者 | /#search、/#links、/#online | 搜尋紀錄 `search-history`<br>短網址 `links`<br>沒有短網址 `links-empty`<br>線上使用者 `online` |
| 備份與還原 | /#tools | 有資料 `tools`<br>匯入：確認 `import-confirm`<br>匯入：進行中 `import-progress`<br>匯入：完成 `import-done` |
| 總覽 | /dashboard.html#overview | 有資料 `overview`<br>深色 `overview-dark`<br>AI 週回顧已關閉 `overview-digest-off`<br>全新帳號 `overview-empty`<br>載入中 `overview-loading`<br>載入失敗 `overview-error`<br>未登入 `dashboard-signed-out` |
| 洞察 | /dashboard.html#insights | 主題 `insights`<br>展開依據 `insights-evidence`<br>調整主題 `insights-adjust`<br>探索路徑 `insights-paths`<br>和前一期比 `insights-changes`<br>一起出現的主題 `insights-pairs`<br>長期線索 `insights-long`<br>網站統計 `insights-sites` |
| 歷史 | /dashboard.html#history | 有資料 `history`<br>深色 `history-dark`<br>搜尋，依頁面 `history-search`<br>搜尋，逐筆造訪 `history-search-visits`<br>展開造訪時間 `history-search-times`<br>搜尋無結果 `history-no-results` |
| 停留時間 | /dashboard.html#recap | 近 30 天 `recap` |
| 匯入與設定 | /dashboard.html#settings | 有資料 `settings`<br>AI 週回顧的資料說明 `settings-digest`<br>全新帳號 `settings-empty` |
| 帳號與朋友 | /community.html | 登入 `community-signed-out`<br>登入失敗 `community-login-error`<br>用邀請碼註冊 `community-register`<br>帳號 `community-account`<br>新金鑰只顯示一次 `community-secret`<br>興趣分析 `community-interests`<br>朋友與配對 `community-friends`<br>朋友與配對，深色 `community-friends-dark`<br>還沒有朋友 `community-friends-empty`<br>分享 `community-shares`<br>載入失敗 `community-error` |
| 使用說明 | /help.html | 全文 `help`<br>深色 `help-dark`<br>搜尋 `help-search` |
| 公開分享頁（伺服器輸出） | /share/…、/collection/…、/s/… | 興趣摘要 `public-interests`<br>興趣摘要，深色 `public-interests-dark`<br>選集 `public-collection`<br>選集，深色 `public-collection-dark`<br>分享已失效 `public-expired`<br>短網址已失效 `public-link-expired` |
| 瀏覽器擴充功能 | 真實 Chromium 擴充功能 | 首次連線 `extension-setup`<br>記錄中 `extension-recording`<br>挑選分頁 `extension-tabs` |

## 重現

```bash
export REVIEW_DIR=/磁碟上的暫存資料夾   # 不要放在 repo 裡
mkdir -p $REVIEW_DIR/data
T=docs/design-review/tools
npm run build
# 1. 合成資料：在空資料庫啟動一次服務，跑 seed，再停掉
bash $T/serve.sh 18160 $PWD/dist/web seed
node $T/seed.mjs http://127.0.0.1:18160 design-review-master-token-0123456789abcdef $REVIEW_DIR/data/tokens.json
kill "$(cat $REVIEW_DIR/data/seed.pid)"
# 2. 每個版本用自己的介面、伺服器程式和資料庫副本；舊版在 SOURCE_ROOT 指到舊版 checkout
bash $T/serve.sh 18161 $PWD/dist/web new
# 3. 截圖：desktop 與 mobile 各一次，擴充功能另外拍
node $T/capture.mjs http://127.0.0.1:18161 $REVIEW_DIR/data/tokens.json $REVIEW_DIR/shots/new desktop
node $T/capture.mjs http://127.0.0.1:18161 $REVIEW_DIR/data/tokens.json $REVIEW_DIR/shots/new mobile
node $T/capture-extension.mjs http://127.0.0.1:18161 $REVIEW_DIR/data/tokens.json dist/chromium $REVIEW_DIR/shots/new
# 4. 量測：對比、按鍵大小、窄版與放大文字、鍵盤；以及同任務比較
node $T/audit.mjs http://127.0.0.1:18161 $REVIEW_DIR/data/tokens.json
node $T/tasks.mjs $REVIEW_DIR/data/tokens.json old=http://127.0.0.1:18162 new=http://127.0.0.1:18161
# 5. 前後對照圖
node $T/boards.mjs $REVIEW_DIR/shots/old $REVIEW_DIR/boards $REVIEW_DIR/shots/new
```
