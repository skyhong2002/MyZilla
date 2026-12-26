import { icon } from "./icons";
import { siteHeader, siteFooter } from "./shell";
import { minuteFormat, displayUrl, shortUrl } from "./format";
import { pageLabel } from "../shared/page-label";
import { favicon, configureFavicons } from "./favicons";
import { installTabCollector } from "./tab-collector";
import { rowActions, installCapture } from "./curation";
import { startGuide } from "./rows";
import "./app.css";
import "./review.css";
import { revealCurrent } from "./reveal";
import {
  installUX,
  pendingUI,
  errorMessage,
  announce,
  discardChanges,
  clearDirty,
  isDirty,
  reauthenticate,
} from "./ux";
import { dwellPanel } from "./dwell";
import { personalInsights } from "./personal-insights";
import { aiDigest } from "./digest";
import type { Settings } from "../shared/events";
import { webUrl, type SiteSummary, type Visit } from "../shared/model";
import {
  readNavigation,
  navigationUrl,
  periods,
  viewLabels,
  type View,
} from "./navigation";

const extension = ["chrome-extension:", "moz-extension:"].includes(
  location.protocol,
);
const browser = extension
  ? (await import("webextension-polyfill")).default
  : undefined;
const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ]!,
  );
const duration = (ms: number) => {
  const seconds = Math.round(ms / 1000);
  return seconds < 60
    ? `${seconds} 秒`
    : seconds < 3600
      ? `${Math.floor(seconds / 60)} 分`
      : `${Math.floor(seconds / 3600)} 小時 ${Math.floor((seconds % 3600) / 60)} 分`;
};
type HistoryVisit = Visit & {
  // Only on rows that stand for a page.
  times?: number;
  source: { browser: string; profile: string; device: string };
};
type Report = { sites: SiteSummary[]; visitCount: number };
let state = readNavigation(new URL(location.href), extension);
let config: Settings | undefined;
let report: Report | undefined;
let visits: HistoryVisit[] = [];
let recent: HistoryVisit[] = [];
let totalMatches = 0;
let visitTotal = 0;
let grouped = false;
let token = extension ? "" : (sessionStorage.getItem("myzilla-token") ?? "");
let authenticated = !!token;
let busy = false;
let knownAccount = "",
  renderedURL = location.href,
  restoring = false;
let generation = 0;
let switchingKey = false;
let wasConnected = false;
let searchGeneration = 0;
let siteLimit = 25;

const downloads = (extension ? "https://myzilla.observe.tw" : "") + "/downloads";
const viewCopy: Record<View, string> = {
  overview: "常訪網站、最近看過的頁面，以及這週的重點。",
  history: "在所選期間的全部紀錄中搜尋標題或網址。",
  insights: "從頁面標題和網址，找出反覆出現的主題與探索路徑。",
  recap: "回看這段期間的造訪次數，以及各連結的推估停留時間。",
  settings: extension ? "設定這個瀏覽器如何記錄和同步瀏覽活動。" : "管理連線、匯入既有歷史，核對每個來源的同步筆數。",
};
$("app").innerHTML = `
<a class="skip-link" href="#page-title">跳到主要內容</a>
${siteHeader({ page: "dashboard", active: state.view, extension, login: false, signedOut: !extension && !token, account: extension ? "" : '<span id="account-name" class="account-name"></span><button id="logout" type="button" hidden>登出</button>' })}
<main class="site-main">
<div class="view-toolbar"><nav class="page-nav" aria-label="瀏覽紀錄導覽">${(["overview", "history", "insights", "recap"] as View[]).map((view) => `<a href="#${view}" data-view="${view}">${view === "history" ? "歷史" : viewLabels[view]}</a>`).join("")}</nav></div>
<header class="page-head">
  <div><div class="title-row"><h1 id="page-title" tabindex="-1"></h1><span class="private-badge">${icon("lock")}私人</span></div><p id="page-scope"></p></div>
  <div id="range-controls" class="range-controls">
    <div class="period" role="group" aria-label="回顧範圍">${periods.map(([days, label]) => `<button data-days="${days}">${label}</button>`).join("")}</div>
    <select id="range-select" aria-label="回顧範圍" aria-describedby="range-label">${periods.map(([days, label]) => `<option value="${days}">${label}</option>`).join("")}</select>
    <span id="range-label"></span>
  </div>
</header>
<div id="message" role="status" aria-live="polite"${token ? ' class="sr-only"' : ""}>${token ? "正在讀取你的瀏覽紀錄…" : ""}</div>
<section id="settings" class="${extension ? "extension-settings" : "web-settings"}" aria-labelledby="connection-title">
  <div class="connection">
    <div class="section-heading"><h2 id="connection-title">連接你的瀏覽空間</h2><span id="connection-state" class="status-chip">尚未連線</span></div>
    <p id="connection-copy">完整網址、標題、造訪時間與估計前景時間會同步到你指定的伺服器。</p>
    ${extension ? "" : '<div class="access-help"><form id="account-login" data-form="login"><label>帳號<input name="handle" required autocomplete="username" autocapitalize="none" spellcheck="false"></label><label>密碼<input name="password" type="password" required minlength="12" maxlength="128" autocomplete="current-password"></label><button class="primary">登入</button></form><a class="button google-login" id="google-login" href="/auth/google/start" hidden>使用 Google 帳號登入</a><p class="note">收到邀請碼？<a href="/community.html?view=register">建立帳號</a></p></div><button id="switch-key" type="button" hidden>使用其他存取金鑰</button><details id="key-choice"><summary>使用既有存取金鑰</summary>'}
    ${extension ? '<details id="connection-settings" open><summary>連線設定</summary>' : ""}
    <form id="connect-form">
      ${extension ? '<label class="server-field">伺服器網址<input id="server" type="url" value="https://myzilla.observe.tw" required></label><label>瀏覽器<input id="browser-name" required placeholder="Brave / Zen / Chrome / Arc / Dia"></label><label>設定檔<input id="profile-name" required placeholder="Default / 工作 / 個人"></label><label>裝置<input id="device-name" required placeholder="Sky Mac"></label>' : ""}
      <label class="token-field">存取金鑰<input id="token" type="password" required minlength="32" autocomplete="off" placeholder="貼上你的存取金鑰"></label>
      <button class="${extension ? "primary" : ""}" type="submit">${extension ? "儲存並連線" : "解鎖回顧"}</button>
    </form>
    </details>
  </div>
  ${extension ? "" : `<div id="digest-settings" hidden>
    <h2>AI 週回顧</h2><p id="digest-status" role="status">正在讀取週回顧…</p>
    <p>這是唯一會把瀏覽資料交給外部 AI 的功能。每天有新紀錄時，會送出從你最後一次造訪往前 7 天的頁面標題與網址、瀏覽時段和主題統計，以及更早看過同一頁的月份。不含頁面內文，也不處理其他人的帳號。<a href="/help.html#insights">瞭解週回顧</a></p>
    <details><summary>各項資料怎麼用？</summary><ul>
      <li><strong>標題與網址</strong>用來替頁面分主題，網址包含網站、路徑和參數。</li>
      <li><strong>瀏覽時段</strong>是每段瀏覽的日期、起訖時間和頁數，用來推測你在做什麼。</li>
      <li><strong>主題統計</strong>是各主題的頁數、造訪次數、活躍天數和每日前五主題，主題名稱會沿用先前的分類。</li>
      <li><strong>更早的月份</strong>只附在這 7 天也看過、且更早至少兩個月份看過的頁面，用來找出你反覆回來的內容。</li>
    </ul><p>關閉後不會再送出新資料，已經送出的無法收回。</p></details>
    <label class="digest-switch" hidden><input id="digest-enabled" type="checkbox" class="switch"><span>允許產生 AI 週回顧</span></label>
  </div>`}
  <div id="capture-controls" class="control-row" ${extension ? "" : "hidden"}>
    <div><h2>記錄與同步</h2><p id="capture-status" role="status">正在讀取狀態…</p><p id="sync-status" role="status"></p>
      <p class="note" id="capture-note">現在就能開始記錄，連線後會自動同步。</p></div>
    <div class="actions"><button id="toggle" type="button">開始記錄</button><button id="sync" type="button">立即同步</button></div>
  </div>
  <div class="control-row" ${extension ? "" : "hidden"}>
    <div><h2>匯入既有歷史</h2><p>若已用匯入工具匯入過這個設定檔，直接開始記錄即可，避免重複匯入。</p><a data-favicon-checked="true" href="${downloads}/import-contract.md">多瀏覽器歷史匯入說明</a></div>
    <button id="import" type="button">匯入本設定檔全部歷史</button>
  </div>
</section>
<section id="setup-guide">
  ${extension ? "" : `<div class="section-heading"><div><h2>讓瀏覽紀錄持續累積</h2><p>每個瀏覽器設定檔都要分別設定一次。</p></div></div>
  <ol class="setup-steps list">
    <li><h3>安裝擴充功能</h3><p>下載適合瀏覽器的版本。Zen／Firefox 測試版重啟後需重新載入。</p>
      <a data-favicon-checked="true" href="${downloads}/myzilla-chromium.zip">Brave / Chrome / Arc / Dia</a> <a data-favicon-checked="true" href="${downloads}/myzilla-firefox.zip">Zen / Firefox</a></li>
    <li><h3>連線並開始記錄</h3><p>到<a href="/community.html#account">帳號</a>取得同步金鑰。在擴充功能填入伺服器網址、來源與金鑰，按「儲存並連線」，再按「開始記錄」。</p><a data-favicon-checked="true" href="${downloads}/install.md">查看安裝步驟</a></li>
    <li><h3>找回以前看過的內容</h3><p>首次可匯入全部既有歷史，再到總覽與歷史頁探索。</p><a data-favicon-checked="true" href="${downloads}/import-contract.md">多瀏覽器歷史匯入說明</a></li>
  </ol>`}
  <div id="sources-section" hidden><h2>已同步的來源</h2><p class="note">依瀏覽器、設定檔與裝置列出所有期間的累計紀錄。</p><div id="sources-list" class="list"></div></div>
</section>
<div id="dashboard" class="is-loading" hidden>
<section id="overview-view" data-panel="overview">
  <div id="overview-empty" hidden>${extension ? '<section class="start-guide"><h2>還沒有瀏覽紀錄</h2><p>開始記錄新活動，或匯入這個設定檔的歷史，就能在這裡回顧。</p><a class="button" data-view="settings" href="#settings">前往匯入與設定</a></section>' : startGuide("#settings").replace('href="#settings"', 'href="#settings" data-view="settings"')}</div>
  <div class="stats list">
    <article><strong id="visits-stat">—</strong><span>造訪次數</span></article>
    <article><strong id="sites-stat">—</strong><span>網站與來源</span></article>
    <article><strong id="time-stat">—</strong><span>估計前景時間</span><small id="time-scope"></small></article>
    <article><a href="#recap" data-view="recap" title="查看各連結與估算門檻"><strong id="estimated-stat" data-loading>—</strong><span><span id="estimated-label">推估停留時間</span> →</span></a></article>
  </div>
  <div id="digest-placeholder" aria-hidden="true"></div>
  <a id="digest-link" href="#ai-digest" hidden><span></span><b></b></a>
  <details class="time-note"><summary>前景時間和停留時間差在哪？</summary><p class="note">前景時間由擴充功能記錄，只算分頁真的在最前面的時候。停留時間沒有擴充功能也能算，是從兩次造訪的間隔推估。兩者分開計算，都不代表實際閱讀時間。</p></details>
  <div class="overview-columns">
    <section><div class="section-heading"><h2>經常造訪的網站</h2><div class="sort-control"><label for="metric" class="sr-only">排序依據</label><select id="metric"><option value="visits">造訪次數</option><option value="milliseconds">前景時間</option></select></div></div>
      <div id="ranking" class="ranking list"></div><a class="text-link" href="#insights" data-view="insights" data-facet="sites">所有網站 →</a></section>
    <section class="recent-section"><div class="section-heading"><h2>最近看過的頁面</h2><a href="#history" data-view="history">全部歷史 →</a></div><p class="source-note" id="recent-source"></p><div id="recent-list" class="list"></div></section>
  </div>
  <section id="ai-digest" tabindex="-1" aria-live="polite"></section><div id="personal-overview"></div>
</section>
<section id="insights-view" data-panel="insights" hidden><div id="personal-insights"></div>
<section id="insight-sites" hidden><div class="section-heading"><div><h2>網站統計</h2><p id="sites-count"></p></div><select id="insights-metric" aria-label="統計方式"><option value="visits">造訪次數</option><option value="milliseconds">前景時間</option></select></div>
  <div class="insights-grid"><div id="distribution"></div>
    <div class="table-scroll" id="sites-table"><table class="sites-table"><thead><tr><th scope="col">網站</th><th scope="col">造訪次數</th><th scope="col">前景時間</th></tr></thead><tbody id="sites-list"></tbody></table></div></div>
  <button id="more-sites" type="button" hidden>顯示更多網站</button>
  <p class="method-note">前景時間估計瀏覽器有焦點、分頁啟用且電腦未閒置時的活動，並非實際閱讀時間。<span id="time-scope-note"></span></p></section></section>
<section id="history-view" data-panel="history" hidden>
  <div class="history-tools">
    <label class="search"><span class="sr-only">搜尋造訪紀錄</span>${icon("search")}<input id="search" type="search" maxlength="2000" placeholder="搜尋標題或網址" aria-label="搜尋造訪紀錄"></label>
    <button id="clear-search" type="button" hidden>清除搜尋</button>
    <div class="history-mode" role="group" aria-label="歷史的排列方式"><button type="button" data-group="visits">每次造訪</button><button type="button" data-group="pages">依頁面</button></div>
    <div class="history-summary"><span id="history-count" role="status"></span> <span class="source-note" id="history-source"></span></div>
    <div class="pagination" id="history-top" hidden>
      <button type="button" data-page="-1">上一頁</button><span></span><button type="button" data-page="1">下一頁</button>
    </div>
  </div>
  <div id="history-feedback" role="status"></div>
  <div id="history-list" tabindex="-1"></div>
  <div class="pagination" hidden><button id="previous" data-page="-1" type="button" disabled>上一頁</button><span id="page-info"></span><button id="next" data-page="1" type="button" disabled>下一頁</button></div>
</section>
<section id="recap-view" data-panel="recap" hidden>
  <div id="recap-content" class="list"><div id="visit-summary"></div><article id="dwell-summary" class="recap-chapter"></article></div>
  <section id="dwell-panel"></section><a href="#history" data-view="history" class="button">回到歷史，找回那些頁面 →</a>
</section>
</div>${siteFooter()}
</main>`;

function message(text: string, error = false, retry?: () => Promise<void>) {
  $("message").textContent = text;
  $("message").classList.toggle("sr-only", !error && /^(已連線|正在讀取)/.test(text));
  $("message").classList.toggle("error", error);
  if (retry) {
    const title = document.createElement("strong");
    title.textContent = "暫時讀不到瀏覽紀錄";
    $("message").prepend(title);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "primary";
    button.textContent = "重新載入";
    button.onclick = () => {
      message("正在重新讀取…");
      void run(retry, false);
    };
    $("message").append(button);
  }
}
function updateViewLinks() {
  const active = authenticated ? state.view : "settings";
  document.querySelector(".tab-bar [data-nav-toggle]")?.classList.toggle("current", active === "settings");
  document.querySelectorAll<HTMLElement>("[data-view], [data-tab-view]").forEach((el) => {
    const view = (el.dataset.view ?? el.dataset.tabView) as View;
    el.setAttribute(
      "href",
      navigationUrl(new URL(location.href), { ...state, view }),
    );
    if (view === active || el.dataset.covers?.split(" ").includes(active))
      el.setAttribute("aria-current", "page");
    else el.removeAttribute("aria-current");
  });
}
function applyNavigation(focus = false) {
  renderedURL = location.href;
  const settings = state.view === "settings";
  const signedOut = !authenticated && !extension;
  const title = signedOut ? "登入查看瀏覽紀錄" : viewLabels[authenticated ? state.view : "settings"];
  $("page-title").textContent = title;
  $("settings").hidden = authenticated && !settings;
  $("setup-guide").hidden = !authenticated || !settings;
  document.querySelector<HTMLElement>(".private-badge")!.hidden = signedOut;
  $("connection-state").hidden = signedOut;
  $("dashboard").hidden = !authenticated || settings;
  $("range-controls").hidden = settings || !authenticated;
  document.querySelector<HTMLElement>(".view-toolbar")!.hidden =
    !authenticated || settings;
  document
    .querySelectorAll<HTMLElement>("[data-panel]")
    .forEach((el) => (el.hidden = el.dataset.panel !== state.view));
  updateViewLinks();

  document
    .querySelectorAll<HTMLButtonElement>("[data-days]")
    .forEach((button) => {
      const selected = Number(button.dataset.days) === state.days;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
  $<HTMLSelectElement>("range-select").value = String(state.days);
  ($("metric") as HTMLSelectElement).value = state.metric;
  ($("insights-metric") as HTMLSelectElement).value = state.metric;
  ($("search") as HTMLInputElement).value = state.query;
  $("page-scope").textContent = signedOut ? "" : viewCopy[authenticated ? state.view : "settings"];
  document.title = `${title} · MyZilla`;
  $("sources-section").hidden = !authenticated || $("dashboard").classList.contains("load-failed");
  $("clear-search").hidden = !state.query;
  $("connection-state").textContent = authenticated ? "已連線" : "尚未連線";
  $("connection-state").classList.toggle("connected", authenticated);
  if (extension) {
    const capture = $("capture-controls");
    const connection = $("settings").querySelector<HTMLElement>(".connection")!;
    const first = authenticated ? capture : connection;
    if ($("settings").firstElementChild !== first) $("settings").prepend(first);
    // Once connected the form folds away; it is only needed to change something.
    if (authenticated !== wasConnected)
      $<HTMLDetailsElement>("connection-settings").open = !authenticated;
    wasConnected = authenticated;
    $("connection-title").textContent = authenticated ? "連線" : "連接你的瀏覽空間";
    $("connection-copy").textContent = authenticated
      ? `以「${config?.browser} · ${config?.profile} · ${config?.device}」同步到 ${config?.server}`
      : "完整網址、標題、造訪時間與估計前景時間會同步到你指定的伺服器。";
    $("connect-form").querySelector("button")!.classList.toggle("primary", !authenticated);
    $("toggle").classList.toggle("primary", authenticated && !config?.enabled);
    updateCaptureNote();
  } else {
    $("digest-settings").hidden = !authenticated || knownAccount !== "owner";
    $("connection-title").textContent = authenticated ? "連線狀態" : "登入帳號";
    $("connection-copy").textContent = authenticated
      ? "這個分頁已登入，可直接查看同步紀錄。"
      : "登入只在這個分頁有效，已匯入的紀錄都會保留。";
    const choice = $<HTMLDetailsElement>("key-choice");
    choice.hidden = authenticated && !switchingKey;
    if (authenticated) choice.open = switchingKey;
    $("connect-form").hidden = authenticated && !switchingKey;
    $("switch-key").hidden = !authenticated || switchingKey;
    document
      .querySelectorAll<HTMLElement>(".access-help")
      .forEach((el) => (el.hidden = authenticated));
  }
  if ($("logout")) $("logout").hidden = !authenticated;
  if (!extension)
    document
      .querySelector(".app-header")
      ?.classList.toggle("signed-out", !authenticated);
  revealCurrent($("app"));
  if (focus) {
    $("page-title").focus({ preventScroll: true });
    scrollTo({ top: 0, behavior: "instant" });
  }
  bounds();
}
function writeNavigation(replace = false) {
  history[replace ? "replaceState" : "pushState"](
    null,
    "",
    navigationUrl(new URL(location.href), state),
  );
  applyNavigation();
}
function navigate(view: View) {
  state.view = view;
  writeNavigation();
  applyNavigation(true);
}
function bounds() {
  const now = new Date();
  const from = new Date(now);
  from.setHours(0, 0, 0, 0);
  from.setDate(from.getDate() - state.days + 1);
  if (!state.days) from.setTime(-8_640_000_000_000_000);
  $("range-label").textContent = !state.days
    ? "所有期間，依本機時區"
    : `${from.toLocaleDateString("zh-TW")} — ${now.toLocaleDateString("zh-TW")}`;
  return { from: from.getTime(), to: now.getTime() };
}
async function command(type: string, extra = {}) {
  const response = (await browser!.runtime.sendMessage({ type, ...extra })) as {
    ok: boolean;
    error?: string;
    data: any;
  };
  if (!response?.ok)
    throw new Error(response?.error ?? "擴充功能沒有回應，請重新載入");
  return response.data;
}
function updateCaptureNote() {
  $("capture-note").textContent = authenticated
    ? "暫停後不再記錄新活動，已排程的匯入與離線資料仍會同步。"
    : config?.enabled
      ? "正在本機記錄，連線後會自動同步。"
      : "現在就能開始記錄，連線後會自動同步。";
}
async function status() {
  if (!extension) return;
  const data = await command("status");
  // First setup has no private results yet. Keep the local tab selection.
  if (config && token && (data.config.token !== token || data.config.server !== config.server)) {
    reloadConnection();
    return false;
  }
  config = data.config;
  token = config!.token;
  const inbox = document.querySelector<HTMLAnchorElement>("[data-tabs-inbox]");
  if (inbox) inbox.href = `${config!.server}/#inbox`;
  for (const [id, value] of [
    ["server", config!.server],
    ["browser-name", config!.browser],
    ["profile-name", config!.profile],
    ["device-name", config!.device],
    ["token", token],
  ])
    if (!isDirty($("settings"))) $<HTMLInputElement>(id).value = value;
  updateCaptureNote();
  $("toggle").textContent = config!.enabled ? "暫停記錄" : "開始記錄";
  $("toggle").classList.toggle("primary", authenticated && !config!.enabled);
  $("capture-status").classList.toggle("recording", config!.enabled);
  $("capture-status").textContent =
    `${config!.enabled ? "記錄中" : "已暫停"} · 本機 ${data.total.toLocaleString()} 筆 · 待同步 ${data.pending.toLocaleString()} 筆${data.importStatus ? ` · ${data.importStatus}` : ""}`;
  $("sync-status").classList.toggle("error", !!data.syncStatus?.error);
  $("sync-status").textContent = data.syncStatus?.error
    ? `${errorMessage(data.syncStatus.error)} 請按「立即同步」重試。`
    : data.syncStatus?.at
      ? `最近同步：${new Date(data.syncStatus.at).toLocaleString("zh-TW", minuteFormat)}`
      : "";
  return true;
}
async function api(path: string, method = "GET", body?: unknown) {
  const response = await fetch(`${extension ? config!.server : ""}${path}`, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(60000),
    redirect: "error",
  });
  if (!response.ok) {
    if (response.status === 401) {
      if (!extension && knownAccount) {
        sessionStorage.removeItem("myzilla-token");
        const ok = await reauthenticate(knownAccount);
        token = sessionStorage.getItem("myzilla-token") ?? "";
        throw Error(
          ok
            ? "登入已恢復，請重新送出剛才的操作。"
            : "尚未登入，輸入仍保留。再次送出即可重新登入。",
        );
      }
      authenticated = false;
      if (!extension) {
        token = "";
        sessionStorage.removeItem("myzilla-token");
      }
      applyNavigation();
      throw new Error("金鑰不正確或已失效，請重新輸入。");
    }
    const detail = await response.json().catch(() => ({}));
    throw new Error(detail.error ?? `HTTP ${response.status}`);
  }
  return response.json();
}
configureFavicons(() => ({
  token,
  server: extension ? (config?.server ?? "") : "",
}));
installUX($("app"));
const personal = personalInsights(api);
const digest = aiDigest(api);
const dwell = dwellPanel(api);
// Start a new document for a new credential. No pending callbacks, dialogs or
// cached results from the old connection should be usable with the new one.
function reloadConnection() {
  clearDirty($("settings"));
  if (token || report) {
    state.query = "";
    state.offset = 0;
    history.replaceState(null, "", navigationUrl(new URL(location.href), state));
  }
  location.reload();
}
async function loadIdentity(version: number) {
  if (extension || knownAccount) return;
  const response = await fetch("/api/community/me", {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(20000),
  }).catch(() => null);
  if (!response?.ok) return;
  const account = await response.json().catch(() => null);
  if (!account || version !== generation || !token) return;
  knownAccount = account.id;
  $("account-name").textContent = account.name ?? "";
  $("digest-settings").hidden = knownAccount !== "owner";
}
async function refresh() {
  if (!token) return;
  const version = ++generation;
  const { from, to } = bounds();
  clearTimeout(searchTimer);
  searchGeneration++;
  message("正在讀取你的瀏覽紀錄…");
  // The owner can still turn off the digest if statistics are slow or fail.
  void loadIdentity(version);
  const weekly = digest.load();
  let data: Report;
  try {
    data = await api(`/api/report?from=${from}&to=${to}`);
  } catch (error) {
    if (version !== generation) return;
    $("history-list").removeAttribute("aria-busy");
    updatePagination();
    if (!authenticated || !report || switchingKey) throw error;
    message(`${errorMessage(error)} 目前仍顯示上次結果。`, true, refresh);
    return;
  }
  if (version !== generation) return;
  report = data;
  authenticated = true;
  render();
  applyNavigation();
  await Promise.all([
    loadHistory(),
    loadSection("recent-list", () => loadRecent(from, to)),
    loadSection("sources-list", loadSources),
    personal.load(from, to),
    weekly,
    dwell.load(from, to),
  ]);
  updateViewLinks();
  revealCurrent($("app"));
  if (version !== generation || !authenticated) return;
  message("已連線 · 所有資料來自你的私人伺服器");
  if (location.hash === "#ai-digest" && !$("ai-digest").hidden)
    $("ai-digest").scrollIntoView();
}
function render() {
  if (!report) return;
  $("dashboard").classList.remove("is-loading", "load-failed");
  // A new account gets the first steps instead of a page of zeros.
  const blank = !report.visitCount && !state.days;
  $("overview-empty").hidden = !blank;
  $("overview-view").classList.toggle("no-history", blank);
  const totalTime = report.sites.reduce((sum, s) => sum + s.milliseconds, 0);
  $("visits-stat").textContent = report.visitCount.toLocaleString();
  $("sites-stat").textContent = report.sites.length.toLocaleString();
  $("time-stat").textContent = totalTime ? duration(totalTime) : "尚未記錄";
  const sites = [...report.sites].sort(
    (a, b) => b[state.metric] - a[state.metric],
  );
  const active = sites.filter((s) => s[state.metric] > 0);
  const total = active.reduce((sum, s) => sum + s[state.metric], 0);
  const value = (n: number) =>
    state.metric === "visits" ? `${n.toLocaleString()} 次` : duration(n);
  if (!total) {
    const empty = `<div class="empty"><h3>${state.metric === "visits" ? "還沒有造訪紀錄" : "尚無前景時間"}</h3><p>${state.metric === "visits" ? "切換日期，或從匯入與設定開始加入紀錄。" : "啟用記錄後才會累積前景時間；停留時間頁另有依造訪間隔的推估。"}</p><a href="#settings" data-view="settings">前往匯入與設定 →</a></div>`;
    $("ranking").innerHTML = empty;
    $("distribution").innerHTML = empty;
  } else {
    $("ranking").innerHTML = active
      .slice(0, 8)
      .map(
        (s, i) =>
          `<div class="rank"><span class="rank-number">${i + 1}</span>${favicon("https://" + s.domain)}<div class="rank-main"><div class="rank-label"><strong title="${escape(s.domain)}">${escape(s.domain.replace(/^www\./, ""))}</strong><span>${value(s[state.metric])}</span></div><div class="bar"><i style="width:${(s[state.metric] / active[0][state.metric]) * 100}%"></i></div></div></div>`,
      )
      .join("");
    $("distribution").replaceChildren();
  }
  $("sites-count").textContent =
    `共 ${report.sites.length.toLocaleString()} 個網站與來源，${report.visitCount.toLocaleString()} 次造訪。`;
  $("sites-table").hidden = !total;
  const part = (n: number) =>
    n / total < 0.01 ? "不到 1%" : `${Math.round((n / total) * 100)}%`;
  // The bar and the share follow whichever number the list is sorted by.
  $("sites-list").innerHTML = sites
    .slice(0, siteLimit)
    .map(
      (s) =>
        `<tr><th scope="row" title="${escape(s.domain)}">${favicon("https://" + s.domain)}${escape(s.domain.replace(/^www\./, ""))}<div class="bar"><i style="width:${total ? (s[state.metric] / active[0][state.metric]) * 100 : 0}%"></i></div></th><td>${s.visits.toLocaleString()}${state.metric === "visits" && total ? `<small>${part(s.visits)}</small>` : ""}</td><td>${s.milliseconds ? duration(s.milliseconds) : "—"}${state.metric === "milliseconds" && s.milliseconds ? `<small>${part(s.milliseconds)}</small>` : ""}</td></tr>`,
    )
    .join("");
  $("more-sites").hidden = sites.length <= siteLimit;
  const top = [...report.sites].sort((a, b) => b.visits - a.visits)[0];
  $("visit-summary").innerHTML = report.visitCount
    ? `<article class="recap-chapter"><span>造訪總數</span><strong>${report.visitCount.toLocaleString()}<small> 次造訪</small></strong><p>涵蓋 ${report.sites.length.toLocaleString()} 個網站與來源。</p></article><article class="recap-chapter"><span>最常造訪</span><strong class="recap-domain">${escape(top?.domain ?? "—")}</strong><p>${(top?.visits ?? 0).toLocaleString()} 次造訪，占全部造訪的 ${Math.round(((top?.visits ?? 0) / report.visitCount) * 100)}%。</p></article>`
    : '<div class="empty"><h2>這段期間還沒有紀錄</h2><p>請切換期間或先匯入紀錄。</p></div>';
}
const clock = new Intl.DateTimeFormat("zh-TW", {
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
function dayLabel(date: Date) {
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return "今天";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return "昨天";
  const year = date.getFullYear() === now.getFullYear() ? "" : `${date.getFullYear()}年`;
  return `${year}${date.getMonth() + 1}月${date.getDate()}日 週${"日一二三四五六"[date.getDay()]}`;
}
function highlight(text: string, pattern?: RegExp) {
  if (!pattern) return escape(text);
  return text.split(pattern).map((part, i) =>
    i % 2 ? `<mark>${escape(part)}</mark>` : escape(part),
  ).join("");
}
const sourceText = (v: HistoryVisit, device = true) =>
  [v.source.browser, v.source.profile, device ? v.source.device : ""]
    .filter(Boolean)
    .join(" · ");
// Most rows of a list share one source, so it is named once above the list and
// only the others carry a label. The device is left out when there is only one.
function commonSource(rows: HistoryVisit[], note: HTMLElement) {
  const counts = new Map<string, number>();
  const devices = new Set(rows.map((row) => row.source.device)).size > 1;
  for (const row of rows) {
    const source = sourceText(row, devices);
    counts.set(source, (counts.get(source) ?? 0) + 1);
  }
  const source = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  note.textContent = !source
    ? ""
    : counts.size === 1
      ? `都來自 ${source}`
      : `未標示來源的都來自 ${source}`;
  return { source, devices };
}
type CommonSource = ReturnType<typeof commonSource>;
function visitMarkup(v: HistoryVisit, className: string, common: CommonSource, pattern?: RegExp) {
  const label = pageLabel(v);
  const safe = webUrl(v.url);
  const date = new Date(v.visitedAt);
  const source = sourceText(v, common.devices);
  const decoded = shortUrl(v.url);
  const url = pattern && !pattern.test(decoded) && pattern.test(v.url) ? v.url : decoded;
  const tag = safe ? "a" : "div";
  const action =
    !extension && safe
      ? rowActions({ url: safe, title: (v.title || safe).slice(0, 500) })
      : "";
  return `<div class="visit-row">
    <time datetime="${date.toISOString()}" title="${escape(date.toLocaleString("zh-TW", minuteFormat))}">${className.includes("recent-visit") ? `${date.getMonth()+1}/${date.getDate()}<br>` : ""}${clock.format(date)}</time>
    <${tag} class="${className}" ${safe ? `href="${escape(safe)}" target="_blank" rel="noopener noreferrer"` : ""}>
      ${(safe && favicon(safe)) || '<span class="site-icon" aria-hidden="true">—</span>'}
      <div class="visit-label"><strong title="${escape(label.title)}">${highlight(label.title, pattern)}</strong>
        ${label.detail ? `<small class="page-clue" title="${escape(label.detail)}">${highlight(label.detail, pattern)}</small>` : ""}
        <span title="${escape(displayUrl(v.url))}">${highlight(url, pattern)}</span>
      </div>
      ${source === common.source ? "" : `<small class="visit-source" title="${escape(sourceText(v))}">${escape(source)}</small>`}
    </${tag}>${action}
  </div>`;
}
function historyGroups(common: CommonSource) {
  const pattern = queryPattern();
  const groups = new Map<string, string[]>();
  for (const visit of visits) {
    const day = dayLabel(new Date(visit.visitedAt));
    if (!groups.has(day)) groups.set(day, []);
    groups.get(day)!.push(visitMarkup(visit, "visit", common, pattern));
  }
  return [...groups].map(([day, rows]) =>
    `<section class="history-day"><h2>${day}</h2><div class="list">${rows.join("")}</div></section>`,
  ).join("");
}
// While searching, the same page visited fifty times is one result.
const listing = () => state.group ?? (state.query.trim() ? "pages" : "visits");
function queryPattern() {
  const q = state.query.trim();
  return q ? new RegExp("(" + q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "iu") : undefined;
}
function pageList() {
  const pattern = queryPattern();
  return `<div class="list page-list">${visits
    .map((v) => {
      const row = visitMarkup(v, "visit recent-visit", { source: "", devices: true }, pattern);
      const times = v.times ?? 1;
      const count =
        // The server looks a page up by its address and refuses very long ones.
        times > 1 && v.url.length <= 8000
          ? `<button type="button" class="times-toggle" aria-expanded="false" data-times="${escape(v.url)}">${times.toLocaleString()} 次</button>`
          : `<span class="times-toggle">${times.toLocaleString()} 次</span>`;
      // The count sits between the page and what can be done with it.
      const at = row.search(/<div class="row-actions">|<\/div>\s*$/);
      return `<div class="page-entry">${row.slice(0, at)}${count}${row.slice(at)}<div class="visit-times" hidden></div></div>`;
    })
    .join("")}</div>`;
}
// The period and words behind the list on screen, so an opened page counts the same visits.
let listed = { from: 0, to: 0, q: "" };
const MOST_TIMES = 500;
async function toggleTimes(button: HTMLButtonElement, all = false) {
  const panel = button.closest(".page-entry")!.querySelector<HTMLElement>(".visit-times")!;
  const open = all || button.getAttribute("aria-expanded") !== "true";
  button.setAttribute("aria-expanded", String(open));
  panel.hidden = !open;
  if (!open || panel.hasAttribute("aria-busy") || (panel.dataset.loaded && !all)) return;
  panel.setAttribute("aria-busy", "true");
  const more = panel.querySelector<HTMLButtonElement>("[data-all-times]");
  if (all && more) {
    panel.querySelector("[role=alert]")?.remove();
    more.disabled = true;
  }
  else panel.textContent = "正在讀取造訪時間…";
  try {
    const { from, to, q } = listed;
    const data = await api(
      `/api/visits?${new URLSearchParams({ from: String(from), to: String(to), q, url: button.dataset.times!, offset: "0", limit: String(all ? MOST_TIMES : 12) })}`,
    );
    const rows = data.visits as HistoryVisit[];
    panel.dataset.loaded = "1";
    panel.innerHTML = `<ul>${rows
      .map((v) => {
        const at = new Date(v.visitedAt);
        return `<li><time datetime="${at.toISOString()}">${dayLabel(at)} ${clock.format(at)}</time> <small>${escape(sourceText(v))}</small></li>`;
      })
      .join("")}</ul>${data.total > rows.length ? (all ? `<p>只列出最近 ${rows.length} 次，共 ${data.total.toLocaleString()} 次。</p>` : `<button type="button" data-all-times>${data.total > MOST_TIMES ? `列出最近 ${MOST_TIMES} 次` : `列出全部 ${data.total.toLocaleString()} 次`}</button>${data.total > MOST_TIMES ? `<p>共 ${data.total.toLocaleString()} 次，最多列出最近 ${MOST_TIMES} 次。</p>` : ""}`) : ""}`;
    if (all) {
      panel.tabIndex = -1;
      panel.focus({ preventScroll: true });
    }
  } catch (error) {
    const alert = `<p role="alert">${escape(errorMessage(error))}</p>`;
    if (all && more) {
      // The visits already listed stay, and the same button tries again.
      more.insertAdjacentHTML("beforebegin", alert);
      more.disabled = false;
      more.focus({ preventScroll: true });
    } else panel.innerHTML = `${alert}<button type="button" data-retry-times>重試</button>`;
  } finally {
    panel.removeAttribute("aria-busy");
  }
}
async function loadRecent(from: number, to: number) {
  const version = generation;
  const data = await api(
    `/api/visits?${new URLSearchParams({ from: String(from), to: String(to), limit: "6", offset: "0" })}`,
  );
  if (version !== generation) return;
  recent = data.visits;
  const common = commonSource(recent, $("recent-source"));
  $("recent-list").innerHTML = recent.length
    ? recent.map((v) => visitMarkup(v, "recent-visit", common)).join("")
    : '<p class="empty">這段期間還沒有紀錄，請切換日期。</p>';
}
async function loadSources() {
  const version = generation;
  const data = await api("/api/sources");
  if (version !== generation) return;
  // One row per browser profile; visits and extension time are counts on it.
  const grouped = new Map<
    string,
    { source: HistoryVisit["source"]; visits: number; intervals: number }
  >();
  for (const s of data.sources as {
    source: HistoryVisit["source"];
    kind: string;
    count: number;
  }[]) {
    const key = JSON.stringify([s.source.browser, s.source.profile, s.source.device]);
    const row = grouped.get(key) ?? { source: s.source, visits: 0, intervals: 0 };
    if (s.kind === "visit") row.visits += s.count;
    else row.intervals += s.count;
    grouped.set(key, row);
  }
  const rows = [...grouped.values()];
  const visits = rows.reduce((total, row) => total + row.visits, 0);
  const intervals = rows.reduce((total, row) => total + row.intervals, 0);
  // Foreground time only exists where the extension records, so say where that is.
  const timed = rows.filter((row) => row.intervals);
  const scope =
    timed.length && timed.length < rows.length
      ? `只計 ${timed.map((row) => `${row.source.browser} · ${row.source.profile}`).join("、")}`
      : "";
  $("time-scope").textContent = scope;
  $("time-scope-note").textContent = scope ? `${scope}，其他來源還沒有啟用記錄。` : "";
  $("sources-list").innerHTML = rows.length
    ? rows.map((s) => `<div class="source-row">
        <div><strong>${escape(s.source.browser)} · ${escape(s.source.profile)}</strong><span>${escape(s.source.device)}</span></div>
        <span>${s.visits.toLocaleString()} 筆造訪</span><span>${s.intervals ? `${s.intervals.toLocaleString()} 段前景時間` : "尚無前景時間"}</span></div>`).join("") +
      `<div class="source-row"><strong>合計 ${rows.length} 個來源</strong><strong>${visits.toLocaleString()} 筆造訪</strong><strong>${intervals.toLocaleString()} 段前景時間</strong></div>`
    : '<p class="empty">尚無同步來源，完成一次匯入後會顯示在這裡。</p>';
}
async function loadSection(id: string, job: () => Promise<void>) {
  const version = generation;
  const target = $(id);
  target.setAttribute("aria-busy", "true");
  try {
    await job();
  } catch (error) {
    if (version !== generation) return;
    if (id === "recent-list") $("recent-source").replaceChildren();
    target.innerHTML = `<div role="alert">${escape(errorMessage(error))} <button type="button">重新載入</button></div>`;
    target.querySelector("button")!.onclick = () => {
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
      void loadSection(id, job);
    };
  } finally {
    if (version === generation) target.removeAttribute("aria-busy");
  }
}
async function loadHistory() {
  if (!token) return;
  const version = ++searchGeneration;
  const { from, to } = bounds();
  const q = state.query;
  $("history-feedback").classList.toggle("sr-only", !visits.length);
  $("history-feedback").textContent = visits.length ? "正在搜尋，先前結果尚未更新…" : "正在搜尋…";
  $("history-list").setAttribute("aria-busy", "true");
  updatePagination();
  try {
    const data = await api(
      `/api/visits?${new URLSearchParams({ from: String(from), to: String(to), q, offset: String(state.offset), limit: "200", ...(listing() === "pages" ? { group: "page" } : {}) })}`,
    );
    if (version !== searchGeneration) return;
    if (state.offset > 0 && state.offset >= data.total) {
      state.offset = Math.max(0, Math.floor((data.total - 1) / 200) * 200);
      writeNavigation(true);
      await loadHistory();
      return;
    }
    listed = { from, to, q };
    visits = data.visits;
    totalMatches = data.total;
    visitTotal = data.visitTotal ?? data.total;
    // An older server ignores the request and lists every visit.
    grouped = !!data.grouped;
    $("history-feedback").textContent = "";
    renderHistory();
  } catch (e) {
    if (version === searchGeneration) {
      $("history-feedback").classList.remove("sr-only");
      $("history-feedback").innerHTML =
        `${escape(errorMessage(e))}${visits.length ? " 先前結果尚未更新。" : ""} <button data-history-retry>重試搜尋</button>`;
    }
  } finally {
    if (version === searchGeneration) {
      $("history-list").removeAttribute("aria-busy");
      updatePagination();
    }
  }
}
function renderHistory() {
  $("clear-search").hidden = !state.query;
  $("history-count").textContent = grouped
    ? `${totalMatches.toLocaleString()} 個頁面，共 ${visitTotal.toLocaleString()} 次造訪`
    : `共 ${totalMatches.toLocaleString()} 次造訪`;
  document.querySelectorAll<HTMLButtonElement>("[data-group]").forEach((b) =>
    b.setAttribute("aria-pressed", String(b.dataset.group === (grouped ? "pages" : "visits"))),
  );
  $("history-source").textContent = "";
  const common = grouped ? null : commonSource(visits, $("history-source"));
  $("history-list").innerHTML = visits.length
    ? common ? historyGroups(common) : pageList()
    : `<div class="empty"><h2>${state.query ? "找不到符合的紀錄" : "這段期間還沒有紀錄"}</h2><p>${state.query ? "請改用其他關鍵字或清除搜尋。" : "請切換日期或從擴充功能同步。"}</p></div>`;
  $("page-info").textContent =
    totalMatches && visits.length
      ? `${state.offset + 1}–${Math.min(state.offset + visits.length, totalMatches)} / ${totalMatches.toLocaleString()}`
      : "0 筆";
  $("history-top").hidden = $("page-info").parentElement!.hidden = totalMatches <= 200;
  $("history-top").querySelector("span")!.textContent = $("page-info").textContent;
}
function updatePagination() {
  const loading = busy || $("history-list").hasAttribute("aria-busy") ||
    !!$("history-feedback").querySelector("[data-history-retry]");
  for (const button of $("history-view").querySelectorAll<HTMLButtonElement>("[data-page]")) {
    button.disabled = loading || (button.dataset.page === "-1"
      ? state.offset === 0
      : state.offset + visits.length >= totalMatches);
  }
}
async function run(job: () => Promise<void>, blocking = true) {
  if (busy && blocking) return;
  if (blocking) busy = true;
  const finish = pendingUI($("app"), blocking);
  try {
    await job();
  } catch (error) {
    // Nothing loaded yet: keep one explanation with a retry instead of an empty page.
    if (!report && token && authenticated) {
      $("dashboard").classList.remove("is-loading");
      $("dashboard").classList.add("load-failed");
      $("sources-section").hidden = true;
      message(`${errorMessage(error)} 瀏覽紀錄沒有變動。`, true, refresh);
    } else {
      message(errorMessage(error), true);
      announce(errorMessage(error), true);
    }
  } finally {
    if (blocking) busy = false;
    finish();
    updatePagination();
  }
}
$("app").addEventListener("click", (event) => {
  const target = event.target as HTMLElement;
  const link = target.closest<HTMLAnchorElement>("a[data-view], a[data-tab-view]");
  if (
    link &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.shiftKey &&
    !event.altKey
  ) {
    event.preventDefault();
    navigate((link.dataset.view ?? link.dataset.tabView) as View);
    if (link.matches(".topbar-search") && authenticated) $("search").focus();
    if (link.dataset.facet) personal.show(link.dataset.facet);
  }
  const times = target.closest<HTMLButtonElement>("button[data-times]");
  if (times) void toggleTimes(times);
  if (target.closest("[data-all-times]"))
    void toggleTimes(target.closest(".page-entry")!.querySelector<HTMLButtonElement>("[data-times]")!, true);
  if (target.closest("[data-retry-times]")) {
    const entry = target.closest(".page-entry")!;
    const opened = entry.querySelector<HTMLButtonElement>("[data-times]")!;
    opened.setAttribute("aria-expanded", "false");
    opened.focus({ preventScroll: true });
    void toggleTimes(opened);
  }
  const group = target.closest<HTMLButtonElement>("[data-group]");
  if (group && group.dataset.group !== (grouped ? "pages" : "visits")) {
    state.group = group.dataset.group as typeof state.group;
    state.offset = 0;
    writeNavigation();
    void run(loadHistory, false);
  }
  if (target.closest("[data-history-retry]")) {
    $("search").focus();
    void run(loadHistory, false);
  }
  if (target.closest("#clear-search")) {
    clearTimeout(searchTimer);
    state.query = "";
    state.offset = 0;
    writeNavigation();
    $("search").focus();
    void run(loadHistory, false);
  }
});
$("connect-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const server = extension
    ? ($("server") as HTMLInputElement).value.trim()
    : "";
  const entered = ($("token") as HTMLInputElement).value.trim();
  let permission = Promise.resolve(true);
  if (extension) {
    try {
      const url = new URL(server);
      permission = browser!.permissions.request({
        origins: [`${url.protocol}//${url.hostname}/*`],
      });
    } catch {
      message("伺服器網址格式不正確", true);
      return;
    }
  }
  void run(async () => {
    if (!(await permission)) throw new Error("未授權連線，設定尚未儲存");
    if (extension) {
      await command("save", {
        server,
        token: entered,
        browser: ($("browser-name") as HTMLInputElement).value,
        profile: ($("profile-name") as HTMLInputElement).value,
        device: ($("device-name") as HTMLInputElement).value,
      });
      clearDirty($("settings"));
      if (!(await status())) return;
    } else {
      sessionStorage.setItem("myzilla-token", entered);
      if (entered !== token) return reloadConnection();
    }
    await refresh();
    switchingKey = false;
    applyNavigation();
    clearDirty($("settings"));
    $("page-title").focus();
  });
});
// Signing in here saves a trip to the account page.
$("account-login")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.target as HTMLFormElement;
  const input = Object.fromEntries(new FormData(form));
  form.querySelector("[role=alert]")?.remove();
  void run(async () => {
    const response = await fetch("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(20000),
    }).catch(() => null);
    const result = await response?.json().catch(() => ({}));
    if (!response?.ok) {
      const error = document.createElement("p");
      error.setAttribute("role", "alert");
      error.textContent = result?.error ?? "目前無法登入，請檢查網路後重試。";
      form.querySelector("button")!.before(error);
      return;
    }
    sessionStorage.setItem("myzilla-token", result.token);
    form.reset();
    reloadConnection();
  });
});
// Asked even when signed in: signing out or an expired key returns to this form.
if (!extension)
  void fetch("/auth/google/config")
    .then((r) => r.json())
    .then((config) => ($("google-login").hidden = !config.enabled))
    .catch(() => undefined);
$("switch-key")?.addEventListener("click", () => {
  switchingKey = true;
  applyNavigation();
  $("token").focus();
});
$("logout")?.addEventListener("click", async () => {
  if (!(await discardChanges($("app")))) return;
  clearDirty($("app"));
  await fetch("/api/community/logout", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(5000),
  }).catch(() => undefined);
  sessionStorage.removeItem("myzilla-token");
  location.reload();
});
for (const type of ["toggle", "sync", "import"])
  $(type)?.addEventListener("click", () => {
    void run(async () => {
      message(type === "import" ? "正在匯入全部歷史，請稍候…" : "正在處理…");
      await command(type);
      if (!(await status())) return;
      if (token) await refresh();
      else message("");
    });
  });
const rangeSelect = $<HTMLSelectElement>("range-select");
async function selectPeriod(days: number) {
  if (!(await discardChanges($("app")))) {
    rangeSelect.value = String(state.days);
    return;
  }
  clearDirty($("app"));
  state.days = days;
  state.offset = 0;
  writeNavigation();
  void run(refresh, false);
}
rangeSelect.addEventListener("change", () => void selectPeriod(Number(rangeSelect.value)));
document.querySelectorAll<HTMLButtonElement>("[data-days]").forEach((button) =>
  button.addEventListener("click", () => void selectPeriod(Number(button.dataset.days))),
);
for (const id of ["metric", "insights-metric"])
  $(id).addEventListener("change", () => {
    state.metric = $<HTMLSelectElement>(id).value as typeof state.metric;
    writeNavigation();
    render();
  });
$("more-sites").addEventListener("click", () => {
  siteLimit += 50;
  render();
});
let searchTimer: ReturnType<typeof setTimeout>;
$("search").addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchGeneration++;
  state.query = ($("search") as HTMLInputElement).value;
  state.offset = 0;
  $("history-list").setAttribute("aria-busy", "true");
  updatePagination();
  writeNavigation(true);
  searchTimer = setTimeout(
    () =>
      void loadHistory().catch((error) => message(errorMessage(error), true)),
    250,
  );
});
$("history-view").addEventListener("click", (event) => {
  const page = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-page]");
  if (!page || page.disabled) return;
  state.offset = Math.max(0, state.offset + Number(page.dataset.page) * 200);
  writeNavigation();
  void loadHistory().then(() => {
    if (state.view !== "history") return;
    $("history-view").scrollIntoView();
    $("history-list").focus({ preventScroll: true });
  });
});
const restoreNavigation = async () => {
  if (restoring || location.href === renderedURL) return;
  restoring = true;
  if (!(await discardChanges($("app")))) {
    history.replaceState(null, "", renderedURL);
    restoring = false;
    return;
  }
  clearDirty($("app"));
  clearTimeout(searchTimer);
  const searching = $("history-list").hasAttribute("aria-busy");
  const old = state;
  state = readNavigation(new URL(location.href), extension);
  applyNavigation();
  if (old.days !== state.days)
    void run(refresh, false);
  else {
    render();
    if (searching || old.query !== state.query || old.offset !== state.offset || old.group !== state.group)
      void loadHistory().catch((error) => message(errorMessage(error), true));
  }
  restoring = false;
};
addEventListener("popstate", restoreNavigation);
addEventListener("hashchange", restoreNavigation);
applyNavigation();
void run(async () => {
  if (extension) await status();
  if (token) await refresh();
}, false);
if (extension)
  setInterval(() => {
    if (!busy && !document.querySelector("input:focus"))
      void status().catch((error) => message(errorMessage(error), true));
  }, 5000);

if (!extension) installCapture(api);

if (extension) installTabCollector(command, api, () => config?.server ?? "");
