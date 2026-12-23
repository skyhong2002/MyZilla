import { siteHeader, siteFooter } from "./shell";
import { minuteFormat, displayUrl } from "./format";
import { pageLabel } from "../shared/page-label";
import { favicon, configureFavicons } from "./favicons";
import { installTabCollector } from "./tab-collector";
import { captureButton, installCapture } from "./curation";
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
  source: { browser: string; profile: string; device: string };
};
type Report = { sites: SiteSummary[]; visitCount: number };
let state = readNavigation(new URL(location.href), extension);
let config: Settings | undefined;
let report: Report | undefined;
let visits: HistoryVisit[] = [];
let recent: HistoryVisit[] = [];
let totalMatches = 0;
let token = extension ? "" : (sessionStorage.getItem("myzilla-token") ?? "");
let authenticated = !!token;
let busy = false;
let knownAccount = "",
  renderedURL = location.href,
  restoring = false;
let generation = 0;
let switchingKey = false;
let searchGeneration = 0;
let siteLimit = 25;
// Validated categorical order; the folded "其他網站" slice is always neutral.
const colors = [1, 2, 3, 4, 5].map((n) => `var(--chart-${n})`);
const otherColor = "var(--chart-other)";

$("app").innerHTML = `
<a class="skip-link" href="#page-title">跳到主要內容</a>
${siteHeader({ page: "dashboard", active: state.view, extension, signedOut: !extension && !token, account: extension ? "" : '<span id="account-name" class="account-name"></span><button id="logout" type="button" hidden>登出</button>' })}
<main class="site-main">
<section class="profile"><div class="profile-copy"><div class="title-row"><h1 id="page-title" tabindex="-1">瀏覽回顧</h1><span class="private-badge">私人</span></div><p id="page-scope">總覽 · 全部紀錄</p></div></section>
<div class="view-toolbar"><nav class="page-nav" aria-label="瀏覽紀錄導覽">${(["overview", "insights", "history", "recap"] as View[]).map((view) => `<a href="#${view}" data-view="${view}">${viewLabels[view]}</a>`).join("")}</nav>
<div id="range-controls" class="range-controls"><div class="period" role="group" aria-label="回顧範圍"><button data-days="1">今天</button><button data-days="7">近 7 天</button><button data-days="30">近 30 天</button><button data-days="0">全部</button></div><span id="range-label"></span></div></div>
<div id="message" role="status" aria-live="polite">${extension ? "預設暫停記錄。設定連線後，即可開始同步。" : token ? "正在讀取你的瀏覽紀錄…" : "解鎖後，查看自己的瀏覽紀錄。"}</div>
<section id="settings" class="connection" aria-labelledby="connection-title"><div class="section-heading"><div><h2 id="connection-title">${extension ? "連接你的瀏覽空間" : "開啟你的私人回顧"}</h2><p id="connection-copy">${extension ? "完整網址、標題、造訪時間與估計前景時間會同步至你指定的伺服器。" : "輸入存取金鑰以讀取紀錄。金鑰只保留在此分頁工作階段。"}</p></div><span id="connection-state" class="status-chip">尚未連線</span></div>
${extension ? "" : '<button id="switch-key" type="button" hidden>使用其他存取金鑰</button>'}<form id="connect-form">${extension ? '<label class="server-field">伺服器網址<input id="server" type="url" value="https://myzilla.observe.tw" required /></label><label>瀏覽器<input id="browser-name" required placeholder="Brave / Zen / Chrome / Arc / Dia"/></label><label>設定檔<input id="profile-name" required placeholder="Default / 工作 / 個人"/></label><label>裝置<input id="device-name" required placeholder="Sky Mac"/></label>' : ""}<label class="token-field">存取金鑰<input id="token" type="password" required minlength="32" autocomplete="off" placeholder="貼上你的存取金鑰"/></label><button class="primary" type="submit">${extension ? "儲存並連線" : "解鎖回顧"} <span aria-hidden="true">↗</span></button></form>
${!extension ? '<p class="access-help"><a href="/community.html">使用帳號登入／建立擁有者帳號 →</a></p><p class="access-help">已完成歷史匯入？直接解鎖即可查看。要累積新的紀錄，請在下方安裝擴充功能。</p>' : ""}
<div id="capture-controls" ${extension ? "" : "hidden"}><div class="section-heading"><div><h3>紀錄與同步</h3><p>開始後累積新的活動；離線紀錄會保留，連線後補送。</p></div></div><div class="actions"><button id="toggle" class="primary" type="button">開始記錄</button><button id="sync" type="button">立即同步</button><button id="import" type="button">匯入本設定檔全部歷史</button></div><p id="capture-status"></p><p class="note">已透過原生工具匯入此設定檔的歷史，直接開始記錄即可，避免重複匯入。</p></div>
</section>
<section id="setup-guide" class="setup-guide"><div class="section-heading"><div><h2>讓瀏覽紀錄持續累積</h2><p>每個瀏覽器設定檔分別設定一次，就能在這裡一起回顧。</p></div></div><div class="setup-steps"><article><span class="step-number">01</span><h3>安裝擴充功能</h3><p>在使用中的瀏覽器與設定檔安裝對應版本。</p><a href="${extension ? "https://myzilla.observe.tw" : ""}/downloads/myzilla-chromium.zip">Brave / Chrome / Arc / Dia ↗</a><a href="${extension ? "https://myzilla.observe.tw" : ""}/downloads/myzilla-firefox.zip">Zen / Firefox ↗</a><small>Zen／Firefox 測試版重啟後需重新載入。</small></article><article><span class="step-number">02</span><h3>連線並開始記錄</h3><p>從工具列開啟 MyZilla，填入金鑰與來源名稱，按「開始記錄」。</p><a href="${extension ? "https://myzilla.observe.tw" : ""}/downloads/install.md">查看安裝步驟 ↗</a></article><article><span class="step-number">03</span><h3>找回以前看過的內容</h3><p>首次可匯入全部既有歷史，再到總覽與歷史頁探索。</p><a href="${extension ? "https://myzilla.observe.tw" : ""}/downloads/import-contract.md">多瀏覽器歷史匯入說明 ↗</a></article></div><div id="sources-section" hidden><h3>已同步的來源</h3><p class="note">所有期間的累計紀錄，依瀏覽器、設定檔與裝置呈現。</p><div id="sources-list"></div></div></section>
<div id="dashboard" class="is-loading" hidden>
<section id="overview-view" data-panel="overview"><section id="ai-digest" aria-live="polite" hidden></section><div id="personal-overview"></div><div class="stats"><article><strong id="visits-stat">—</strong><span>造訪次數</span></article><article><strong id="sites-stat">—</strong><span>網站與來源</span></article><article><strong id="time-stat">—</strong><span>估計前景時間</span></article><article><strong id="estimated-stat">—</strong><span id="estimated-label">歷史推估停留</span><a href="#recap" data-view="recap">查看各連結與估算門檻 →</a></article></div><p class="note">前景時間由擴充功能記錄；歷史推估依相鄰造訪另計。</p><div class="section-heading"><div><h2>經常造訪的網站</h2><p>從日常的足跡，看看你持續關注什麼。</p></div><div class="sort-control"><label for="metric">排序依據</label><select id="metric"><option value="visits">造訪次數</option><option value="milliseconds">前景時間</option></select></div></div><div id="ranking" class="ranking"></div><a class="text-link" href="#insights" data-view="insights">查看洞察與網站統計 →</a><section class="recent-section"><div class="section-heading"><h2>最近看過的頁面</h2><a class="text-link" href="#history" data-view="history">全部歷史 →</a></div><div id="recent-list"></div></section></section>
<section id="insights-view" data-panel="insights" hidden><div id="personal-insights"></div><details><summary>網站使用統計</summary><div class="section-heading"><div><h2>你的注意力分布</h2><p>以造訪次數和估計前景時間，從兩個角度回顧瀏覽習慣。</p></div><select id="insights-metric" aria-label="洞察統計方式"><option value="visits">造訪次數</option><option value="milliseconds">前景時間</option></select></div><div class="insights-grid"><div id="distribution"></div><div id="insight-summary" class="insight-summary"></div></div><p class="method-note">前景時間估計瀏覽器有焦點、分頁啟用且電腦未閒置時的活動，並非實際閱讀時間。</p><div class="section-heading"><h2>所有網站</h2><span id="sites-count"></span></div><div class="table-scroll"><table class="sites-table"><thead><tr><th scope="col">網站</th><th scope="col">造訪次數</th><th scope="col">前景時間</th></tr></thead><tbody id="sites-list"></tbody></table></div><button id="more-sites" type="button" hidden>顯示更多網站</button></details></section>
<section id="history-view" data-panel="history" hidden><div class="section-heading"><div><h2>瀏覽歷史</h2><p id="history-count">搜尋所有已同步的紀錄。</p></div><label class="search"><span class="sr-only">搜尋造訪紀錄</span><input id="search" type="search" maxlength="2000" placeholder="搜尋標題或網址" aria-label="搜尋造訪紀錄"/></label></div><div id="history-feedback" role="status"></div><button id="clear-search" type="button" hidden>清除搜尋</button><div id="history-list"></div><div class="pagination"><button id="previous" type="button" disabled>← 上一頁</button><span id="page-info"></span><button id="next" type="button" disabled>下一頁 →</button></div></section>
<section id="recap-view" data-panel="recap" hidden><h2 class="recap-title">這段時間，你看了些什麼？</h2><p class="note">依目前選取期間的全部紀錄整理。</p><div id="recap-content"></div><section id="dwell-panel"></section><a href="#history" data-view="history" class="button">回到歷史，找回那些頁面 →</a></section>
</div>${siteFooter()}
</main>`;

function message(text: string, error = false, retry?: () => Promise<void>) {
  $("message").textContent = text;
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
function applyNavigation(focus = false) {
  renderedURL = location.href;
  const settings = state.view === "settings";
  $("page-title").textContent = settings ? "匯入與設定" : "瀏覽回顧";
  $("settings").hidden = authenticated && !settings;
  $("setup-guide").hidden = authenticated && !settings;
  $("dashboard").hidden = !authenticated || settings;
  $("range-controls").hidden = settings || !authenticated;
  document.querySelector<HTMLElement>(".view-toolbar")!.hidden =
    !authenticated || settings;
  document
    .querySelectorAll<HTMLElement>("[data-panel]")
    .forEach((el) => (el.hidden = el.dataset.panel !== state.view));
  document.querySelectorAll<HTMLElement>("[data-view]").forEach((el) => {
    const view = el.dataset.view as View;
    el.setAttribute(
      "href",
      navigationUrl(new URL(location.href), { ...state, view }),
    );
    if (view === state.view) el.setAttribute("aria-current", "page");
    else el.removeAttribute("aria-current");
  });
  // The phone tab covers all four review pages.
  document.querySelectorAll<HTMLElement>("[data-covers]").forEach((el) => {
    if (el.dataset.covers!.split(" ").includes(state.view))
      el.setAttribute("aria-current", "page");
    else el.removeAttribute("aria-current");
  });
  document
    .querySelectorAll<HTMLButtonElement>("[data-days]")
    .forEach((button) => {
      const selected = Number(button.dataset.days) === state.days;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
  ($("metric") as HTMLSelectElement).value = state.metric;
  ($("insights-metric") as HTMLSelectElement).value = state.metric;
  ($("search") as HTMLInputElement).value = state.query;
  const range =
    state.days === 0
      ? "全部紀錄"
      : state.days === 1
        ? "今天"
        : `近 ${state.days} 天`;
  $("page-scope").textContent = settings
    ? "管理連線、匯入與同步來源"
    : `${viewLabels[state.view]} · ${range}`;
  document.title = `${viewLabels[state.view]} · MyZilla`;
  $("connection-state").textContent = authenticated ? "已連線" : "尚未連線";
  $("connection-state").classList.toggle("connected", authenticated);
  if (!extension) {
    // Signed in: the key form becomes an explicit "use another key" choice.
    $("connection-title").textContent = authenticated
      ? "私人回顧已開啟"
      : "開啟你的私人回顧";
    $("connection-copy").textContent = authenticated
      ? "這個分頁已登入。要切換到另一把存取金鑰時才需要重新輸入。"
      : "輸入存取金鑰以讀取紀錄。金鑰只保留在此分頁工作階段。";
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
    ? "全部既有紀錄 · 依本機時區"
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
async function status() {
  if (!extension) return;
  const data = await command("status");
  config = data.config;
  token = config!.token;
  for (const [id, value] of [
    ["server", config!.server],
    ["browser-name", config!.browser],
    ["profile-name", config!.profile],
    ["device-name", config!.device],
    ["token", token],
  ])
    if (!isDirty($("settings"))) $<HTMLInputElement>(id).value = value;
  $("toggle").textContent = config!.enabled ? "暫停記錄" : "開始記錄";
  $("capture-status").textContent =
    `${config!.enabled ? "● 記錄中" : "○ 已暫停"} · 本機 ${data.total.toLocaleString()} 筆 · 待同步 ${data.pending.toLocaleString()} 筆${data.importStatus ? ` · ${data.importStatus}` : ""}`;
  if (data.syncStatus?.error) message(data.syncStatus.error, true);
  else if (data.syncStatus?.at)
    message(
      `最近同步：${new Date(data.syncStatus.at).toLocaleString("zh-TW", minuteFormat)}`,
    );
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
async function refresh() {
  if (!token) return;
  const version = ++generation;
  const { from, to } = bounds();

  const data: Report = await api(`/api/report?from=${from}&to=${to}`);
  if (version !== generation) return;
  report = data;
  if (!extension && !knownAccount) {
    const response = await fetch("/api/community/me", {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(20000),
    });
    if (response.ok) {
      const account = await response.json();
      knownAccount = account.id;
      // Same header as the other pages: the signed-in name next to 登出.
      const name = document.getElementById("account-name");
      if (name) name.textContent = account.name ?? "";
    }
  }
  authenticated = true;
  render();
  applyNavigation();
  await Promise.all([
    loadHistory(),
    loadRecent(from, to),
    loadSources(),
    personal.load(from, to),
    digest.load(),
    dwell.load(from, to),
  ]);
  revealCurrent($("app"));
  if (version === generation) message("已連線 · 所有資料來自你的私人伺服器");
}
function render() {
  if (!report) return;
  $("dashboard").classList.remove("is-loading", "load-failed");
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
    const empty = `<div class="empty"><h3>${state.metric === "visits" ? "還沒有造訪紀錄" : "時間正在慢慢累積"}</h3><p>${state.metric === "visits" ? "切換日期，或從匯入與設定開始加入紀錄。" : "啟用記錄後才會累積前景時間；回顧頁另提供歷史停留推估。"}</p><a href="#settings" data-view="settings">前往匯入與設定 →</a></div>`;
    $("ranking").innerHTML = empty;
    $("distribution").innerHTML = empty;
    $("insight-summary").textContent = "目前期間尚無足夠資料。";
  } else {
    $("ranking").innerHTML = active
      .slice(0, 8)
      .map(
        (s, i) =>
          `<div class="rank"><span class="rank-number">${String(i + 1).padStart(2, "0")}</span>${favicon("https://" + s.domain, true)}<div class="rank-main"><div class="rank-label"><strong>${escape(s.domain)}</strong><span>${value(s[state.metric])}</span></div><div class="bar"><i style="width:${(s[state.metric] / active[0][state.metric]) * 100}%"></i></div></div></div>`,
      )
      .join("");
    const parts = active
      .slice(0, 5)
      .map((s) => ({ name: s.domain, value: s[state.metric] }));
    const rest = total - parts.reduce((sum, s) => sum + s.value, 0);
    if (rest) parts.push({ name: "其他網站", value: rest });
    let angle = 0;
    const gradient = parts
      .map((s, i) => {
        const start = angle;
        angle += (s.value / total) * 100;
        return `${s.name === "其他網站" ? otherColor : colors[i]} ${start}% ${angle}%`;
      })
      .join(",");
    $("distribution").innerHTML =
      `<div class="donut" role="img" aria-label="${state.metric === "visits" ? "造訪次數" : "前景時間"}分布" style="background:conic-gradient(${gradient})"><div><span>${state.metric === "visits" ? "總造訪" : "前景時間"}</span><strong>${value(total)}</strong></div></div><ul class="legend">${parts.map((s, i) => `<li><i style="background:${s.name === "其他網站" ? otherColor : colors[i]}"></i><span>${escape(s.name)}</span><b>${s.value / total < 0.01 ? "不到 1" : Math.round((s.value / total) * 100)}%</b></li>`).join("")}</ul>`;
    $("insight-summary").innerHTML =
      `<div class="eyebrow">${state.metric === "visits" ? "最常造訪" : "前景時間最長"}</div><h3>${escape(active[0].domain)}</h3><p>占這段期間${state.metric === "visits" ? "造訪次數" : "估計前景時間"}的 <strong>${Math.round((active[0][state.metric] / total) * 100)}%</strong>。</p><p>共 ${report.sites.length.toLocaleString()} 個網站與來源，${report.visitCount.toLocaleString()} 次造訪。</p>`;
  }
  $("sites-count").textContent =
    `${report.sites.length.toLocaleString()} 個網站與來源`;
  $("sites-list").innerHTML = sites
    .slice(0, siteLimit)
    .map(
      (s) =>
        `<tr><th scope="row">${favicon("https://" + s.domain)}${escape(s.domain)}</th><td>${s.visits.toLocaleString()}</td><td>${duration(s.milliseconds)}</td></tr>`,
    )
    .join("");
  $("more-sites").hidden = sites.length <= siteLimit;
  const top = [...report.sites].sort((a, b) => b.visits - a.visits)[0];
  $("recap-content").innerHTML = report.visitCount
    ? `<article class="recap-chapter"><span>01 / 你的足跡</span><strong>${report.visitCount.toLocaleString()}<small> 次造訪</small></strong><p>你留下了 ${report.sites.length.toLocaleString()} 個網站與來源的紀錄。</p></article><article class="recap-chapter"><span>02 / 最常回來的地方</span><strong class="recap-domain">${escape(top?.domain ?? "—")}</strong><p>${(top?.visits ?? 0).toLocaleString()} 次造訪，占全部造訪的 ${Math.round(((top?.visits ?? 0) / report.visitCount) * 100)}%。</p></article>`
    : '<div class="empty"><h3>等待你的第一段瀏覽足跡</h3><p>切換期間或先匯入紀錄，再回來看看。</p></div>';
}
function visitMarkup(v: HistoryVisit, className: string) {
  const label = pageLabel(v);
  const safe = webUrl(v.url);
  let host = "內部頁面";
  try {
    host = new URL(v.url).hostname || host;
  } catch {}
  return `<div class="visit-row"><${safe ? "a" : "div"} class="${className}" ${safe ? `href="${escape(safe)}" target="_blank" rel="noopener noreferrer"` : ""}><span class="site-icon" aria-hidden="true">${escape(host.slice(0, 1).toUpperCase())}</span><div><strong>${escape(label.title)}</strong>${label.detail ? `<small class="page-clue">${escape(label.detail)}</small>` : ""}<span>${escape(displayUrl(v.url))}</span><small>${escape(v.source.browser)} · ${escape(v.source.profile)} · ${escape(v.source.device)}</small></div><time>${new Date(v.visitedAt).toLocaleString("zh-TW", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })}</time><span aria-hidden="true">${safe ? "↗" : "·"}</span></${safe ? "a" : "div"}>${!extension && safe ? captureButton({ url: safe, title: (v.title || safe).slice(0, 500) }) + `<a class="save-history-link" href="/?captureUrl=${encodeURIComponent(safe)}&captureTitle=${encodeURIComponent(v.title.slice(0, 500))}#bookmark">加入我的網址</a>` : ""}</div>`;
}
async function loadRecent(from: number, to: number) {
  const version = generation;
  const data = await api(
    `/api/visits?${new URLSearchParams({ from: String(from), to: String(to), limit: "6", offset: "0" })}`,
  );
  if (version !== generation) return;
  recent = data.visits;
  $("recent-list").innerHTML = recent.length
    ? recent.map((v) => visitMarkup(v, "recent-visit")).join("")
    : '<p class="empty">這段期間還沒有紀錄。</p>';
}
async function loadSources() {
  const data = await api("/api/sources");
  $("sources-section").hidden = false;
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
  $("sources-list").innerHTML = grouped.size
    ? [...grouped.values()]
        .map(
          (s) =>
            `<div class="source-row"><div><strong>${escape(s.source.browser)} · ${escape(s.source.profile)}</strong><span>${escape(s.source.device)}</span></div><span>${s.visits.toLocaleString()} 筆造訪${s.intervals ? ` · ${s.intervals.toLocaleString()} 段前景時間` : ""}</span></div>`,
        )
        .join("")
    : '<p class="empty">尚無同步來源，完成一次匯入後會顯示在這裡。</p>';
}
async function loadHistory() {
  if (!token) return;
  const version = ++searchGeneration;
  const { from, to } = bounds();
  $("history-feedback").textContent = "正在搜尋，先前結果尚未更新…";
  $("history-list").setAttribute("aria-busy", "true");
  try {
    const data = await api(
      `/api/visits?${new URLSearchParams({ from: String(from), to: String(to), q: state.query, offset: String(state.offset), limit: "200" })}`,
    );
    if (version !== searchGeneration) return;
    if (state.offset > 0 && state.offset >= data.total) {
      state.offset = Math.max(0, Math.floor((data.total - 1) / 200) * 200);
      writeNavigation(true);
      await loadHistory();
      return;
    }
    visits = data.visits;
    totalMatches = data.total;
    $("history-feedback").textContent = "";
    renderHistory();
  } catch (e) {
    if (version === searchGeneration)
      $("history-feedback").innerHTML =
        `${escape(errorMessage(e))} 先前結果尚未更新。 <button data-history-retry>重試搜尋</button>`;
  } finally {
    if (version === searchGeneration)
      $("history-list").removeAttribute("aria-busy");
  }
}
function renderHistory() {
  $("clear-search").hidden = !state.query;
  $("history-count").textContent =
    `共 ${totalMatches.toLocaleString()} 筆${state.query ? "符合的" : ""}造訪 · 搜尋涵蓋所選期間全部紀錄`;
  $("history-list").innerHTML = visits.length
    ? visits.map((v) => visitMarkup(v, "visit")).join("")
    : `<div class="empty"><h3>${state.query ? "找不到符合的紀錄" : "這段期間還沒有紀錄"}</h3><p>試試其他關鍵字、切換日期，或從擴充功能同步。</p></div>`;
  $("page-info").textContent =
    totalMatches && visits.length
      ? `${state.offset + 1}–${Math.min(state.offset + visits.length, totalMatches)} / ${totalMatches.toLocaleString()}`
      : "0 筆";
  ($("previous") as HTMLButtonElement).disabled = busy || state.offset === 0;
  ($("next") as HTMLButtonElement).disabled =
    busy || state.offset + visits.length >= totalMatches;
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
      message(`${errorMessage(error)} 瀏覽紀錄沒有變動。`, true, refresh);
    } else {
      message(errorMessage(error), true);
      announce(errorMessage(error), true);
    }
  } finally {
    if (blocking) busy = false;
    finish();
    if (report) {
      ($("previous") as HTMLButtonElement).disabled =
        busy || state.offset === 0;
      ($("next") as HTMLButtonElement).disabled =
        busy || state.offset + visits.length >= totalMatches;
    }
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
  }
  if (target.closest("[data-history-retry]")) void run(loadHistory, false);
  if (target.closest("#clear-search")) {
    state.query = "";
    state.offset = 0;
    writeNavigation();
    applyNavigation();
    void run(loadHistory, false).then(() => $("search").focus());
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
      await status();
    } else {
      if (token !== entered) knownAccount = "";
      token = entered;
      sessionStorage.setItem("myzilla-token", token);
    }
    await refresh();
    switchingKey = false;
    applyNavigation();
    clearDirty($("settings"));
  });
});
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
      await status();
      if (token) await refresh();
    });
  });
document.querySelectorAll<HTMLButtonElement>("[data-days]").forEach((button) =>
  button.addEventListener("click", async () => {
    if (!(await discardChanges($("app")))) return;
    clearDirty($("app"));
    state.days = Number(button.dataset.days);
    state.offset = 0;
    writeNavigation();
    void run(refresh, false);
  }),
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
  writeNavigation(true);
  searchTimer = setTimeout(
    () =>
      void loadHistory().catch((error) => message(errorMessage(error), true)),
    250,
  );
});
$("previous").addEventListener("click", () => {
  state.offset = Math.max(0, state.offset - 200);
  writeNavigation();
  void run(loadHistory, false);
});
$("next").addEventListener("click", () => {
  if (state.offset + 200 < totalMatches) {
    state.offset += 200;
    writeNavigation();
    void run(loadHistory, false);
  }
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
  const old = state;
  state = readNavigation(new URL(location.href), extension);
  applyNavigation();
  if (old.days !== state.days)
    void refresh().catch((error) => message(errorMessage(error), true));
  else {
    render();
    if (old.query !== state.query || old.offset !== state.offset)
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
