// Screenshot inventory for the MyZilla design review. docs/design-review/states.md
// documents the same IDs; change both together and only between rounds that
// re-shoot the baseline.
//
// account: owner | friend | empty | none      api: normal | loading | error
// view:    photograph the viewport only (dialogs, menus, notices)
// digestOff: the account switched the AI digest off; the last one is kept
// fake:    write requests answered locally so no state changes the shared DB
export const NOW = Date.parse("2026-11-12T22:30:00+08:00");
export const SIZES = {
  desktop: { width: 1440, height: 900, deviceScaleFactor: 1, maxHeight: 2400 },
  mobile: { width: 390, height: 844, deviceScaleFactor: 2, maxHeight: 1688, isMobile: true, hasTouch: true },
};
// A step is { click | fill | file | wait | expire }. `click` lists selectors in
// order of preference, so one inventory drives both the old and the new
// interface; an `optional` step is skipped where that control does not exist.
const key = 'text="使用既有存取金鑰"';
const menu = { click: [".more-menu summary"], optional: true };
const button = (name) => `role=button[name="${name}"]`;
const wrongKey = "wrong-key-".repeat(4);
export const STATES = [
  // Entry (index.html)
  { id: "entry-signed-out", path: "/", account: "none" },
  { id: "entry-signed-out-dark", path: "/", account: "none", theme: "dark" },
  { id: "entry-key-open", path: "/", account: "none", steps: [{ click: [key] }], view: true },
  { id: "entry-key-rejected", path: "/", account: "none", steps: [{ click: [key] }, { fill: ['[name="token"]', wrongKey] }, { click: [button("開啟我的入口")] }], view: true },
  // Home
  { id: "home", path: "/#home" },
  { id: "home-dark", path: "/#home", theme: "dark" },
  { id: "home-empty", path: "/#home", account: "empty" },
  { id: "home-loading", path: "/#home", api: "loading" },
  { id: "home-error", path: "/#home", api: "error" },
  { id: "home-digest-off", path: "/#home", digestOff: true },
  { id: "menu-open", path: "/#home", only: "mobile", steps: [{ click: ["[data-nav-toggle]"] }], view: true },
  // Links, movies, moods
  { id: "bookmarks", path: "/#bookmark" },
  { id: "bookmarks-dark", path: "/#bookmark", theme: "dark" },
  { id: "bookmarks-empty", path: "/#bookmark", account: "empty" },
  { id: "bookmarks-no-results", path: "/?scope=all&q=zzqxv&sort=recent&offset=0&audience=mine#bookmark" },
  { id: "bookmark-menu", path: "/#bookmark", steps: [menu], view: true },
  { id: "bookmark-editor", path: "/#bookmark", steps: [{ click: [button("新增網址")] }], view: true },
  { id: "bookmark-field-error", path: "/#bookmark", steps: [{ click: [button("新增網址")] }, { fill: ["#editor [name=title]", "口琴譜下載"] }, { fill: ["#editor [name=url]", "ftp://example.org/score"] }, { click: ["#editor button:has-text('儲存')"] }], view: true },
  { id: "bookmark-discard", path: "/#bookmark", steps: [{ click: [button("新增網址")] }, { fill: ["#editor [name=title]", "還沒寫完"] }, { click: ["#editor button:has-text('取消')"] }], view: true },
  { id: "bookmark-share", path: "/#bookmark", steps: [menu, { click: [button("建立分享連結")] }], view: true },
  { id: "bookmark-share-created", path: "/#bookmark", fake: true, steps: [menu, { click: [button("建立分享連結")] }, { click: ["#editor button:has-text('建立連結')"] }], view: true },
  { id: "bookmark-delete-confirm", path: "/#bookmark", steps: [menu, { click: [button("刪除")] }], view: true },
  { id: "bookmark-delete-undo", path: "/#bookmark", fake: true, steps: [menu, { click: [button("刪除")] }, { click: [".ux-confirm [data-confirm]"] }], view: true },
  { id: "session-expired", path: "/#bookmark", steps: [{ click: [button("新增網址")] }, { fill: ["#editor [name=title]", "口琴譜下載"] }, { fill: ["#editor [name=url]", "https://example.org/score"] }, { expire: true }, { click: ["#editor button:has-text('儲存')"] }], view: true },
  { id: "articles", path: "/#article" },
  { id: "friend-links", path: "/?audience=friends#movie" },
  { id: "movies", path: "/#movie" },
  { id: "movie-editor", path: "/#movie", steps: [{ click: [button("新增電影")] }], view: true },
  { id: "movie-summary", path: "/#movie", steps: [menu, { click: [button("朋友觀影概況")] }], view: true },
  { id: "moods", path: "/#mood" },
  { id: "mood-editor", path: "/#mood", steps: [{ click: [button("新增心情")] }], view: true },
  // Inbox and collections
  { id: "inbox", path: "/#inbox" },
  { id: "inbox-selected", path: "/#inbox", steps: [{ click: ["[data-select-all]"] }], view: true },
  { id: "inbox-dismissed", path: "/?status=dismissed#inbox" },
  { id: "inbox-empty", path: "/#inbox", account: "empty" },
  { id: "inbox-add", path: "/#inbox", steps: [{ click: [button("加入連結")] }], view: true },
  { id: "topic-pages", path: "/#home", steps: [{ click: ["a:has-text('挑選相關頁面')"] }, { wait: 900 }] },
  { id: "capture-dialog", path: "/dashboard.html#history", steps: [{ click: ["#history-list .row-menu summary"], optional: true }, { click: ["#history-list .curate-button"] }, { wait: 500 }], view: true },
  { id: "collections", path: "/#collections" },
  { id: "collections-dark", path: "/#collections", theme: "dark" },
  { id: "collections-empty", path: "/#collections", account: "empty" },
  { id: "collections-friends", path: "/?audience=friends#collections" },
  { id: "collections-archived", path: "/?audience=archived#collections" },
  { id: "collection-detail", path: "/?collection={trip}#collections" },
  { id: "collection-editor", path: "/?collection={selfHost}#collections", account: "friend" },
  { id: "collection-reader", path: "/?collection={trip}#collections", account: "friend" },
  { id: "collection-new", path: "/#collections", steps: [{ click: [button("建立主題選集")] }], view: true },
  { id: "collection-share", path: "/?collection={trip}#collections", steps: [{ click: [button("預覽與分享")] }], view: true },
  // Records and tools
  { id: "search-history", path: "/#search" },
  { id: "links", path: "/#links" },
  { id: "links-empty", path: "/#links", account: "empty" },
  { id: "online", path: "/#online" },
  { id: "tools", path: "/#tools" },
  { id: "import-confirm", path: "/#tools", steps: [{ file: true }, { click: [button("匯入全部項目")] }], view: true },
  { id: "import-progress", path: "/#tools", fake: "hang", steps: [{ file: true }, { click: [button("匯入全部項目")] }, { click: [".ux-confirm [data-confirm]"] }], view: true },
  { id: "import-done", path: "/#tools", fake: true, steps: [{ file: true }, { click: [button("匯入全部項目")] }, { click: [".ux-confirm [data-confirm]"] }, { wait: 700 }], view: true },
  // Browsing review (dashboard.html)
  { id: "overview", path: "/dashboard.html#overview" },
  { id: "overview-dark", path: "/dashboard.html#overview", theme: "dark" },
  { id: "overview-empty", path: "/dashboard.html#overview", account: "empty" },
  { id: "overview-loading", path: "/dashboard.html#overview", api: "loading" },
  { id: "overview-error", path: "/dashboard.html#overview", api: "error" },
  { id: "overview-digest-off", path: "/dashboard.html#overview", digestOff: true, scrollTo: "#ai-digest" },
  { id: "insights", path: "/dashboard.html#insights" },
  { id: "insights-evidence", path: "/dashboard.html#insights", steps: [{ click: ["#insight-map [data-evidence] summary"] }, { wait: 500 }] },
  { id: "insights-adjust", path: "/dashboard.html#insights", steps: [{ click: ["#insight-map .topic > summary"], optional: true }, { wait: 300 }, { click: ['#insight-map summary:has-text("調整這個主題")'] }] },
  { id: "insights-paths", path: "/dashboard.html#insights", steps: [{ click: ['[data-jump="paths"]'] }, { wait: 500 }] },
  { id: "insights-changes", path: "/dashboard.html#insights", steps: [{ click: ['[data-jump="changes"]'] }, { wait: 500 }] },
  { id: "insights-pairs", path: "/dashboard.html#insights", steps: [{ click: ['[data-jump="pairs"]'] }, { wait: 500 }] },
  { id: "insights-long", path: "/dashboard.html#insights", steps: [{ click: ['[data-jump="long"]'] }, { wait: 500 }] },
  { id: "insights-sites", path: "/dashboard.html#insights", steps: [{ click: ['[data-jump="sites"]', 'summary:has-text("網站使用統計")'] }], scrollTo: "#distribution" },
  { id: "history", path: "/dashboard.html#history" },
  { id: "history-dark", path: "/dashboard.html#history", theme: "dark" },
  { id: "history-search", path: "/dashboard.html?q=%E5%8F%A3%E7%90%B4#history" },
  { id: "history-search-visits", path: "/dashboard.html?q=%E5%8F%A3%E7%90%B4&group=visits#history" },
  { id: "history-search-times", path: "/dashboard.html?q=%E5%8F%A3%E7%90%B4#history", steps: [{ click: ["button.times-toggle"], optional: true }, { wait: 300 }] },
  { id: "history-no-results", path: "/dashboard.html?q=zzqxv#history" },
  { id: "recap", path: "/dashboard.html?range=30#recap" },
  { id: "settings", path: "/dashboard.html#settings" },
  { id: "settings-digest", path: "/dashboard.html#settings", steps: [{ click: ["#digest-settings summary"], optional: true }] },
  { id: "settings-empty", path: "/dashboard.html#settings", account: "empty" },
  { id: "dashboard-signed-out", path: "/dashboard.html", account: "none" },
  // Account and friends (community.html)
  { id: "community-signed-out", path: "/community.html", account: "none" },
  { id: "community-login-error", path: "/community.html", account: "none", steps: [{ fill: ['[data-form="login"] [name="handle"]', "lin"] }, { fill: ['[data-form="login"] [name="password"]', "not-the-password"] }, { click: ['[data-form="login"] button'] }, { wait: 500 }], view: true },
  { id: "community-register", path: "/community.html", account: "none", steps: [{ click: ['summary:has-text("邀請")', '.login-switch a'] }] },
  { id: "community-account", path: "/community.html#account" },
  { id: "community-secret", path: "/community.html#account", fake: true, steps: [{ click: [button("建立同步金鑰"), button("建立／更換同步金鑰")] }, { click: [".ux-confirm [data-confirm]"], optional: true }], view: true },
  { id: "community-interests", path: "/community.html#interests" },
  { id: "community-friends", path: "/community.html#friends" },
  { id: "community-friends-dark", path: "/community.html#friends", theme: "dark" },
  { id: "community-friends-empty", path: "/community.html#friends", account: "empty" },
  { id: "community-shares", path: "/community.html#shares" },
  { id: "community-error", path: "/community.html#account", api: "error" },
  // Help
  { id: "help", path: "/help.html", account: "none" },
  { id: "help-dark", path: "/help.html", account: "none", theme: "dark" },
  { id: "help-search", path: "/help.html", account: "none", steps: [{ fill: ["#help-search", "分享"] }] },
  // Public pages rendered by the server
  { id: "public-interests", path: "/share/{interestShare}", account: "none" },
  { id: "public-interests-dark", path: "/share/{interestShare}", account: "none", theme: "dark" },
  { id: "public-collection", path: "/collection/{collectionShare}", account: "none" },
  { id: "public-collection-dark", path: "/collection/{collectionShare}", account: "none", theme: "dark" },
  { id: "public-expired", path: "/collection/expired-link", account: "none" },
  { id: "public-link-expired", path: "/s/expired-link", account: "none" },
];
// Photographed by capture-extension.mjs in a real extension.
export const EXTENSION_STATES = [
  { id: "extension-setup" },
  { id: "extension-recording" },
  { id: "extension-tabs" },
];

// A fixed, fictional weekly digest; the real one comes from a scheduled AI job.
export const DIGEST = {
  enabled: true,
  digest: {
    created: Date.parse("2026-11-12T08:00:00+08:00"),
    from: NOW - 7 * 86400000,
    to: NOW,
    headline: "這週一半時間在處理自架服務的連線問題，晚上則回到口琴與金澤行程。",
    observations: [
      { title: "Tunnel 連線問題花了三個晚上", text: "反覆查 Cloudflare Tunnel 文件與 Hono 的 issue，最後在部署筆記記下 keep-alive 設定。", evidence: ["r1"] },
      { title: "口琴練習變規律", text: "五天都打開練習紀錄與同一支呼吸教學影片。", evidence: ["r2"] },
      { title: "旅行規劃進入細節", text: "從整體攻略轉到市場營業時間與交通。", evidence: [] },
    ],
    threads: [
      { title: "SQLite 備份與 checkpoint", why: "看過兩次 WAL 說明，還沒寫進備份腳本。", evidence: ["r3"] },
    ],
    question: "這次旅行要不要帶口琴？",
    refs: {
      r1: { kind: "page", url: "https://github.com/honojs/hono/issues/3921", title: "Streaming response stalls behind Cloudflare Tunnel", days: 3, earlierMonths: [] },
      r2: { kind: "page", url: "https://hackmd.io/@lin/harmonica-practice-log", title: "口琴練習紀錄 2026 秋 - HackMD", days: 5, earlierMonths: ["2026-10"] },
      r3: { kind: "page", url: "https://www.sqlite.org/wal.html", title: "Write-Ahead Logging - SQLite", days: 2, earlierMonths: [] },
    },
    stats: { visits: 412 },
    models: { classifier: "sky-fast", interpreter: "sky-quality" },
  },
};
export const IMPORT_FILE = {
  version: 1,
  items: [
    { id: "11111111-1111-4111-8111-111111111111", kind: "bookmark", title: "鐵道博物館", url: "https://www.railway.museum/", scope: "personal", tags: ["鐵道"], notes: "", visibility: "private" },
    { id: "22222222-2222-4222-8222-222222222222", kind: "article", title: "如何挑選第一把半音階口琴", url: "https://example.org/harmonica-guide", scope: "personal", tags: ["口琴"], notes: "", visibility: "friends" },
    { id: "33333333-3333-4333-8333-333333333333", kind: "movie", title: "神隱少女", url: "", scope: "home", tags: [], notes: "", visibility: "private", rating: 9, watched: 4 },
  ],
};

