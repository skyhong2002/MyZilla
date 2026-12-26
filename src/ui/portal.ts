import { siteHeader, siteFooter, sectionTabs, type Section } from "./shell";
import { dayLabel, displayUrl, recentTime, shortUrl } from "./format";
import { icon } from "./icons";
import { favicon } from "./favicons";
import { captureButton, installCapture } from "./curation";
import {
  workspace,
  loadWorkspace,
  installWorkspace,
  hydrateHome,
  homeLoading,
} from "./workspace";
import "./app.css";
import "./portal.css";
import {
  installUX,
  pendingUI,
  errorMessage,
  announce,
  confirmAction,
  discardChanges,
  clearDirty,
  copyControl,
  focusHeading,
  reauthenticate,
} from "./ux";
import { engines, scopes, type PortalItem } from "../portal/model";
const root = document.getElementById("portal")!;
// The static product introduction in index.html stays crawlable and is kept in the signed-out entry.
const productIntro = root.querySelector("#product-intro")?.outerHTML ?? "";
const esc = (s: unknown) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (ch) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        ch
      ]!,
  );
const labels: Record<string, string> = {
  home: "今天",
  inbox: "待整理",
  collections: "主題選集",
  bookmark: "我的網址",
  article: "我的網摘",
  movie: "我的電影",
  mood: "我的心情",
  search: "搜尋紀錄",
  links: "短網址管理",
  online: "線上使用者",
  tools: "備份與還原",
};
const moods = {
  happy: "開心",
  calm: "平靜",
  busy: "忙碌",
  tired: "疲憊",
  sad: "低落",
};
let me: any,
  listing: any = { items: [], total: 0 },
  notice = "",
  busy = false,
  editing: any;
let cancelImport = false;
let loadFailed = false;
// A finished import or save gets a success tone and, for imports, a next step.
let noticeTone: "" | "success" | "error" = "";
let googleEnabled = false;
// What a new share link opens and until when, shown while the link is on screen.
let shareInfo = "";
let filtersOpen = false;
// Picking pages for a topic is a step of the insights, not of the inbox.
const activeSection = () =>
  kind === "inbox" && new URL(location.href).searchParams.has("topic")
    ? "insights"
    : (kind as Section);
let loadVersion = 0;
let renderedURL = location.href,
  restoring = false;
installUX(root);
let params = new URL(location.href).searchParams;
let kind = Object.hasOwn(labels, location.hash.slice(1))
  ? location.hash.slice(1)
  : "home";
// Moods are a diary, so the newest entry leads; links lead with what is in use.
const defaultSort = () => (kind === "mood" ? "created" : "recent");
let scope = params.get("scope") ?? "all",
  query = params.get("q") ?? "",
  sort = params.get("sort") ?? defaultSort(),
  offset = Math.max(0, Number(params.get("offset")) || 0),
  audience = params.get("audience") === "friends" ? "friends" : "mine";
const token = () => sessionStorage.getItem("myzilla-token") ?? "";
// The private RSS export only changes when this account writes something, so a
// download is reused until the next write or a different credential.
let feedCache: { credential: string; blob: Blob } | undefined;
const options = (values: Record<string, string>, selected: string) =>
  Object.entries(values)
    .map(
      ([id, name]) =>
        `<option value="${id}" ${id === selected ? "selected" : ""}>${esc(name)}</option>`,
    )
    .join("");
async function api(path: string, method = "GET", body?: unknown) {
  if (method !== "GET") feedCache = undefined;
  const r = await fetch(path, {
    method,
    headers: {
      Authorization: `Bearer ${token()}`,
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
    redirect: "error",
  });
  if (!r.ok) {
    if (r.status === 401) {
      sessionStorage.removeItem("myzilla-token");
      if (me?.account?.id) {
        const ok = await reauthenticate(me.account.id);
        throw Error(
          ok
            ? "登入已恢復，請重新送出剛才的操作。"
            : "尚未登入，輸入仍保留。再次送出即可重新登入。",
        );
      }
      render();
      throw Error("存取金鑰不正確或已失效，請重新輸入，或使用帳號登入。");
    }
    const value = await r.json().catch(() => ({}));
    throw Object.assign(Error(value.error ?? `HTTP ${r.status}`), {
      fields: value.fields,
      status: r.status,
    });
  }
  return r.json();
}
function state() {
  const u = new URL(location.href);
  u.hash = kind;
  u.search = "";
  for (const [key, value] of Object.entries({
    scope,
    q: query,
    sort,
    offset: String(offset),
    audience,
  }))
    u.searchParams.set(key, value);
  history.pushState(null, "", u);
}
function header() {
  const signedIn = !!(me || token());
  return siteHeader({
    page: "portal",
    active: activeSection(),
    signedOut: !signedIn,
    // The entry already holds the sign-in form.
    login: false,
    account: signedIn
      ? `${me ? `<span class="account-name">${esc(me.account.name)}</span>` : ""}<button data-action="logout">登出</button>`
      : "",
  });
}
const pageHead = (title: string, text = "", actions = "", extra = "") =>
  `<div class="page-head ${extra}"><div><h1>${title}</h1>${text ? `<p>${text}</p>` : ""}</div>${actions ? `<div class="actions">${actions}</div>` : ""}</div>`;
function welcome(legacyOpen: boolean) {
  const sample = [
    ["半音階口琴的呼吸練習", "example.org", "昨天 21:40", "口琴"],
    ["金澤三日散步路線", "example.net", "昨天 20:12", "旅行"],
    ["手沖咖啡的水溫與時間", "example.com", "11月9日", "咖啡"],
  ];
  return `<section class="public-welcome"><div class="welcome-copy"><h1>瀏覽過的、收藏的，都在自己手上。</h1><p class="lead">MyZilla 是自架的個人入口：收藏網址與網摘、整理主題選集，並搜尋自己在各瀏覽器留下的瀏覽紀錄。</p><p class="note">${icon("lock")}私人內容只在登入後顯示。</p>
<figure class="welcome-sample"><div aria-hidden="true"><div class="sample-search">${icon("search")}<span>找一篇看過的文章</span></div>${sample.map(([title, host, when, tag]) => `<div class="sample-row"><span class="link-favicon">${title[0]}</span><span><strong>${title}</strong><small>${host}</small></span><span class="tag">${tag}</span><small>${when}</small></div>`).join("")}</div><figcaption>虛構範例：在歷史搜尋「口琴」，找回〈半音階口琴的呼吸練習〉。選「整理」（手機上從「更多動作」開啟），輸入「每日練習」，按「建立私人選集並加入」。下次從入口的「主題選集」就能找到這篇文章。</figcaption></figure></div>
<div class="welcome-card"><h2>登入我的入口</h2><form data-form="login"><label>帳號<input name="handle" required autocomplete="username" autocapitalize="none" spellcheck="false"></label><label>密碼<input name="password" type="password" required minlength="12" maxlength="128" autocomplete="current-password"></label><button class="primary">登入</button></form><a class="button google-login" data-google-login href="/auth/google/start" ${googleEnabled ? "" : "hidden"}>使用 Google 帳號登入</a><p class="welcome-invite"><a href="/community.html?view=register">使用邀請碼建立帳號</a><br>沒有邀請碼？請向站主索取。新帳號有自己的空間，看不到邀請人的歷史。</p><details class="legacy-access" ${legacyOpen ? "open" : ""}><summary>使用既有存取金鑰</summary><form data-form="unlock"><label>存取金鑰<input name="token" type="password" minlength="32" required autocomplete="off"></label><button>開啟我的入口</button><p class="note"><a href="/help.html#login">金鑰是什麼？第一次登入說明</a></p></form></details></div></section>${productIntro}`;
}
// Placeholder rows shaped like the lists that replace them.
const skeleton = () =>
  `<div class="skeleton" role="status"><span class="sr-only">正在讀取內容</span>${'<div aria-hidden="true"><i></i><span><b></b><b></b></span></div>'.repeat(6)}</div>`;
function render() {
  renderedURL = location.href;
  const signedIn = !!(me || token());
  // Keep key entry available after a rejected key or an expired saved session.
  const legacyOpen =
    !!root.querySelector<HTMLDetailsElement>(".legacy-access")?.open ||
    !!root.querySelector(".skeleton");
  document.title = `${me || token() ? labels[kind] : "登入"} · MyZilla`;
  const copy = copyControl(notice);
  const body = me
    ? content()
    : !token()
      ? welcome(legacyOpen)
      : kind === "home" && !loadFailed
        ? homeLoading()
        : pageHead(labels[kind]) +
        (loadFailed
          ? `<section class="error-state" role="alert"><h2>暫時讀不到你的入口</h2><p>${esc(notice)}</p><p class="note">收藏與瀏覽紀錄都沒有變動。</p><button class="primary" data-action="retry-load">重新載入</button></section>`
          : skeleton());
  // Someone may already be typing in the home search while the rest loads.
  const old = root.querySelector<HTMLFormElement>(".home-search");
  const typed = old && {
    q: (old.elements.namedItem("q") as HTMLInputElement).value,
    where: (old.elements.namedItem("where") as HTMLSelectElement).value,
    focused: old.contains(document.activeElement)
      ? (document.activeElement as HTMLInputElement).name
      : "",
  };
  root.innerHTML = `<a class="skip-link" href="#portal-main">跳到主要內容</a><div class="portal-shell${signedIn ? "" : " portal-public"}">${header()}<div class="portal-layout"><main id="portal-main" tabindex="-1">${signedIn ? sectionTabs(activeSection() === kind ? (kind as Section) : "home", "同組頁面") : ""}<div class="notice-row${copy ? " has-copy" : ""}"><div id="notice" class="${noticeTone}" role="status" aria-live="polite">${loadFailed && !me ? "" : esc(notice)}${noticeTone === "success" && notice.startsWith("已匯入") ? ' <a href="#bookmark">查看我的網址</a>' : ""}</div>${copy}${copy && shareInfo ? `<p class="share-info">${shareInfo} · <a href="#links">管理連結</a></p>` : ""}</div>${body}</main></div>${siteFooter()}<dialog id="editor" aria-label="收藏編輯與分享"></dialog></div>`;
  const search = root.querySelector<HTMLFormElement>(".home-search");
  if (!typed || !search) return;
  (search.elements.namedItem("q") as HTMLInputElement).value = typed.q;
  (search.elements.namedItem("where") as HTMLSelectElement).value = typed.where;
  if (typed.focused)
    (search.elements.namedItem(typed.focused) as HTMLElement | null)?.focus();
}
function content() {
  if (["home", "inbox", "collections"].includes(kind))
    return workspace(kind, listing);
  if (kind === "tools") return tools();
  if (kind === "online") return online();
  if (kind === "links") return links();
  if (kind === "search") return searches();
  return collection();
}
function online() {
  return `${pageHead("線上使用者", "只列出主動開啟在線顯示、最近五分鐘使用入口的帳號。")}<section class="list"><label class="setting-row"><span><strong>顯示我在線上</strong><small>開啟後，站內登入者可看到你的名稱；最近五分鐘開啟入口視為在線。</small></span><input id="online-opt" type="checkbox" class="switch" ${me.online ? "checked" : ""}></label></section>${listing.users?.length ? `<h2 class="list-title">目前在線 <small>${listing.users.length} 人</small></h2><div class="list">${listing.users.map((u: any) => `<article class="person-row"><span class="avatar" aria-hidden="true">${esc([...u.name][0] ?? "?")}</span><span><strong>${esc(u.name)}</strong><small>@${esc(u.handle)}</small></span><a class="button" href="/community.html#friends">加入朋友</a></article>`).join("")}</div>` : '<p class="empty">目前沒有其他人開啟在線顯示。</p>'}`;
}
function links() {
  return `${pageHead("短網址管理", "從收藏的「建立分享連結」產生。持有連結的人都能開啟該網址；修改收藏的網址，連結也會跟著更新。")}${
    listing.links?.length
      ? `<div class="list">${listing.links.map((link: any) => `<article class="record-row"><div><h2>${esc(link.title)}</h2><p>${link.clicks} 次開啟 · <span>${esc(recentTime(link.expires))} 到期</span></p></div><button data-action="revoke" data-id="${link.id}">撤銷連結</button></article>`).join("")}</div>`
      : `<div class="empty"><p>還沒有分享連結。</p><a class="button" href="#bookmark">從我的網址建立</a></div>`
  }<p class="note">完整短網址只在建立時顯示一次，伺服器不保留原文；遺失時撤銷後重新建立即可。刪除收藏、撤銷或到期後，連結就會失效。</p>`;
}
function searches() {
  return `${pageHead("搜尋紀錄", "記下你從這裡或「今天」送往外部網站的關鍵字，只有自己看得到。")}<form class="external-search" data-form="search"><label><span class="sr-only">關鍵字</span><input name="query" type="search" required maxlength="2000" placeholder="搜尋外部網站"></label><label><span class="sr-only">搜尋網站</span><select name="engine">${options(Object.fromEntries(Object.entries(engines).map(([id, value]) => [id, value.label])), "google")}</select></label><button class="primary">${icon("search")}搜尋並記錄</button></form>${
    listing.items.length
      ? `<div class="list">${listing.items.map((item: any) => `<article class="record-row"><div><h2>${esc(item.query)}</h2><p>${esc(engines[item.engine as keyof typeof engines]?.label)} · ${item.uses} 次 · <span>${esc(recentTime(item.last_used))}</span></p></div><div class="actions"><button data-action="search-again" data-id="${item.id}">再次搜尋</button><button data-action="delete-search" data-id="${item.id}">刪除</button></div></article>`).join("")}</div>`
      : '<p class="empty">尚無搜尋紀錄。</p>'
  }${pagination()}`;
}
const newLabel = () =>
  `新增${labels[kind].replace("我的", "")}`;
function collection() {
  const filtered = !!query || scope !== "all" || audience !== "mine";
  const filters = [
    query ? `關鍵字：${esc(query)}` : "",
    scope !== "all" ? esc(scopes[scope as keyof typeof scopes]) : "",
    audience === "friends" ? "只列出已接受的朋友主動分享的項目" : "",
  ].filter(Boolean);
  const blank: Record<string, string> = {
    bookmark: "把每天會開的網站放進來，常用的會出現在「今天」。",
    article: "留下想再讀一次的文章，加上筆記與標籤。",
    movie: "記下看過的電影、評分，或想看的片單。",
    mood: "寫一句今天的心情，之後可以回頭看。",
  };
  const empty = query
    ? `<div class="empty"><h2>找不到符合「${esc(query)}」的項目</h2><p>換個關鍵字，或清除搜尋看全部${esc(labels[kind].replace("我的", ""))}。</p></div>`
    : filtered
      ? '<div class="empty"><p>目前沒有項目。新增收藏，或調整搜尋與分類。</p></div>'
      : `<div class="empty"><h2>還沒有${esc(labels[kind].replace("我的", ""))}</h2><p>${blank[kind]}</p><button data-action="new">新增第一筆</button></div>`;
  // The heading says whose list this is and what the number counts.
  const total = (listing.total ?? 0).toLocaleString();
  const summary = query
    ? `符合搜尋的有 ${total} 筆`
    : `${scope === "all" ? "" : `${esc(scopes[scope as keyof typeof scopes])}，`}共 ${total} 筆`;
  return `${pageHead(audience === "friends" ? `朋友分享的${labels[kind].replace("我的", "")}` : labels[kind], summary, audience === "friends" ? "" : `<button class="primary" data-action="new">${newLabel()}</button>`, "count-head")}<div class="list-toolbar"><form data-form="find"><label><span class="sr-only">搜尋${labels[kind]}</span><input id="find-query" name="query" type="search" value="${esc(query)}" placeholder="${kind === "movie" ? "片名、筆記或標籤" : kind === "mood" ? "標題、筆記或標籤" : "標題、網址或標籤"}"></label><button>${icon("search")}<span>搜尋</span></button></form><button type="button" class="filter-toggle" data-action="filters" aria-expanded="${filtersOpen || filtered}" aria-controls="list-filters">篩選</button><div class="filters" id="list-filters"><label><span class="sr-only">生活分類</span><select id="scope">${options({ all: "全部分類", ...scopes }, scope)}</select></label><label><span class="sr-only">排序</span><select id="sort">${options(kind === "mood" ? { created: "最新", recent: "最近修改" } : { recent: "最近使用", clicks: "最常開啟", created: "最新加入" }, sort)}</select></label><label><span class="sr-only">內容來源</span><select id="audience">${options({ mine: "自己的", friends: "朋友分享" }, audience)}</select></label></div></div>${filtered ? `<div class="filter-summary"><span>${filters.join(" · ")}</span><button data-action="clear-filters">清除篩選</button></div>` : ""}${listing.items.length ? `<div class="list item-list">${listing.items.map(itemMarkup).join("")}</div>` : empty}${pagination()}`;
}
// What leads a row: the site for links, the score for movies, the mood for moods.
function lead(item: any) {
  if (item.kind === "movie")
    return item.rating
      ? `<span class="item-lead score"><span class="sr-only">評分 </span>${item.rating}<small>/10</small></span>`
      : `<span class="item-lead score">${icon(item.wishlist ? "star" : "movie")}</span>`;
  if (item.kind === "mood")
    return `<span class="item-lead mood mood-${esc(item.mood)}" aria-hidden="true">${icon("heart")}</span>`;
  return `<span class="item-lead">${favicon(item.url, true)}</span>`;
}
function itemMarkup(item: any) {
  const shared = item.owner || item.visibility === "friends";
  const facts =
    item.kind === "movie"
      ? `<p class="item-facts">${[item.wishlist ? "願望清單" : "", item.watched ? `看過 ${item.watched} 次` : "還沒看", item.rating ? "" : "未評分", item.collection ? `收藏：${esc(item.collection)}` : ""].filter(Boolean).join(" · ")}</p>`
      : item.kind === "mood"
        ? `<p class="item-facts">${esc(moods[item.mood as keyof typeof moods])} · ${esc(recentTime(item.created))}</p>`
        : "";
  // Opening a link from its title is counted, so 「最常開啟」 stays meaningful.
  const title = item.url
    ? `<a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer" ${item.owner ? "" : `data-open-id="${item.id}"`} data-favicon-checked="true">${esc(item.title)}</a>`
    : esc(item.title);
  return `<article class="item">${lead(item)}<div class="item-body"><h2>${title}</h2>${facts}${item.url ? `<p class="item-url" title="${esc(displayUrl(item.url))}">${esc(shortUrl(item.url))}</p>` : ""}${item.notes ? `<p class="notes">${esc(item.notes)}</p>` : ""}</div><p class="item-meta">${item.url ? `<span class="meta-host">${esc(shortUrl(item.url).split("/")[0])}</span>` : ""}<span class="visibility ${shared ? "shared" : "private"}">${icon(shared ? "users" : "lock")}${item.owner ? esc(item.owner.name) + " 分享" : item.visibility === "friends" ? "朋友可見" : "私人"}</span><span class="meta-scope">${esc(scopes[item.scope as keyof typeof scopes])}</span>${item.tags.map((t: string) => `<span class="tag">${esc(t)}</span>`).join("")}${item.url && item.clicks ? `<small>${item.clicks} 次開啟${item.lastUsed ? `<span class="when"> · ${esc(dayLabel(item.lastUsed))}</span>` : ""}</small>` : ""}</p>${
    item.url || !item.owner
      ? `<div class="actions">${!item.owner ? `<button data-action="edit" data-id="${item.id}">編輯</button>` : ""}<details class="more-menu"><summary aria-label="更多動作：${esc(item.title)}" title="更多動作">${icon("more")}</summary><div class="menu">${!item.owner ? `<button class="phone-only" data-action="edit" data-id="${item.id}">編輯</button>` : ""}${item.url ? captureButton({ url: item.url, title: item.title }, "放進主題選集") : ""}${!item.owner ? `${item.kind === "movie" ? `<button data-action="movie-summary" data-id="${item.id}">朋友觀影概況</button>` : ""}${item.url ? `<button data-action="link" data-id="${item.id}">建立分享連結</button>` : ""}<button data-action="delete" data-id="${item.id}">刪除</button>` : ""}</div></details></div>`
      : ""
  }</article>`;
}
function pagination() {
  const total = listing.total ?? 0;
  if (total <= 20 && !offset) return "";
  return `<div class="pagination"><button data-action="previous" ${offset === 0 ? "disabled" : ""}>上一頁</button><span>${total ? offset + 1 : 0}–${Math.min(offset + 20, total)} / ${total}</span><button data-action="next" ${offset + 20 >= total ? "disabled" : ""}>下一頁</button></div>`;
}
function tools() {
  return `${pageHead("備份與還原", "備份或還原收藏、復原剛刪除的項目。")}<div class="tool-grid"><section class="panel"><h2>下載備份</h2><p>JSON 包含全部收藏、筆記與標籤，不含帳號密碼或分享連結；RSS 供自己的閱讀器使用。</p><div class="actions"><button data-action="export">下載 JSON 備份</button><button data-action="rss">下載私人書籤 RSS</button></div></section><section class="panel"><h2>從備份還原</h2><p>開始前會先列出更新筆數與朋友可見的項目，不會刪除其他收藏。<a href="/help.html#collections">還原說明</a></p><form data-form="import"><label class="file-pick"><span class="sr-only">匯入 MyZilla JSON</span><span class="file-row"><span class="button" aria-hidden="true">選擇檔案</span><span data-file-name>尚未選擇檔案</span></span><input class="sr-only" type="file" name="file" accept="application/json,.json" required></label><button disabled>匯入全部項目</button></form></section></div><h2 class="list-title">最近刪除的收藏</h2><p class="note">刪除後 10 分鐘內可復原，原分享連結不會恢復。</p>${listing.trash?.length ? `<div class="list">${listing.trash.map((item: any) => `<div class="record-row"><div><h3>${esc(item.title)}</h3><p>${esc(recentTime(item.expires))} 前可復原</p></div><button data-action="restore" data-id="${esc(item.id)}">復原收藏</button></div>`).join("")}</div>` : '<p class="empty">目前沒有可復原的收藏。</p>'}<p class="tool-note">要匯入瀏覽器歷史？<a href="/dashboard.html#settings">前往匯入與設定</a></p>`;
}
function editor(item?: any) {
  editing = item ?? {
    id: crypto.randomUUID(),
    kind,
    scope: scope === "all" ? "personal" : scope,
    visibility: "private",
    tags: [],
    rating: 0,
    watched: 0,
    wishlist: false,
    mood: "calm",
  };
  const v = editing;
  const dialog = document.getElementById("editor") as HTMLDialogElement;
  const noun = labels[v.kind].replace("我的", "");
  const urlField = `<label>網址${v.kind === "movie" ? "（選填）" : ""}<input name="url" type="url" value="${esc(v.url)}" placeholder="https://" ${v.kind === "movie" ? "" : "required autofocus"} maxlength="8000"></label>`;
  const titleField = `<label>${v.kind === "movie" ? "片名" : "標題"}<input name="title" value="${esc(v.title)}" maxlength="500" required ${["movie", "mood"].includes(v.kind) ? "autofocus" : ""}></label>`;
  const visible: Record<string, string> = {
    movie: "片名、網址、評分、觀看與收藏紀錄、標籤與短評",
    mood: "標題、心情、標籤與筆記",
  };
  // Links start from the address, movies from the title, moods from the words.
  dialog.innerHTML = `<form data-form="save"><div class="heading"><h2>${item ? "編輯" : "新增"}${noun}</h2><button type="button" class="dialog-close" data-action="close" aria-label="關閉對話框" title="關閉">${icon("close")}</button></div>${v.kind === "mood" ? `${titleField}<label>目前心情<select name="mood">${options(moods, v.mood)}</select></label>` : v.kind === "movie" ? `${titleField}<div class="form-grid"><label>評分（1–10，可留空）<input name="rating" type="number" min="1" max="10" value="${v.rating || ""}"></label><label>看過幾次<input name="watched" type="number" min="0" max="100000" value="${v.watched}"></label></div><label class="check"><input name="wishlist" type="checkbox" ${v.wishlist ? "checked" : ""}>加入願望清單</label>` : urlField + titleField}<div class="form-grid"><label>生活分類<select name="scope">${options(scopes, v.scope)}</select></label><label>標籤（逗號分隔）<input name="tags" value="${esc(v.tags.join(", "))}"></label></div><label>${v.kind === "movie" ? "短評" : "筆記"}<textarea name="notes" maxlength="10000" rows="3">${esc(v.notes)}</textarea></label>${v.kind === "movie" ? `<div class="form-grid"><label>收藏媒體<input name="collection" value="${esc(v.collection)}" placeholder="DVD、Blu-ray、數位…" maxlength="500"></label>${urlField}</div>` : ""}<fieldset class="choice"><legend>誰能看</legend><label><input type="radio" name="visibility" value="private" ${v.visibility === "friends" ? "" : "checked"}><span><strong>只有自己</strong><small>不會出現在朋友的畫面。</small></span></label><label><input type="radio" name="visibility" value="friends" ${v.visibility === "friends" ? "checked" : ""}><span><strong>已接受的朋友</strong><small>朋友會看到${visible[v.kind] ?? "標題、網址、標籤與筆記"}，看不到瀏覽歷史。</small></span></label></fieldset><p class="note"><a href="/help.html#sharing" target="_blank" rel="noopener noreferrer">分享範圍說明 ↗</a></p><div class="actions dialog-actions"><button type="button" data-action="close">取消</button><button class="primary">儲存</button></div></form>`;
  dialog.showModal();
  dialog.oncancel = (event) => {
    if (busy) {
      event.preventDefault();
      return;
    }
    if (dialog.querySelector("form[data-dirty]")) {
      event.preventDefault();
      void discardChanges(dialog).then((ok) => {
        if (ok) {
          clearDirty(dialog);
          dialog.close();
        }
      });
    }
  };
}
async function load() {
  const version = ++loadVersion,
    credential = token();
  if (!credential) {
    me = undefined;
    render();
    return;
  }
  const nextMe = await api("/api/portal/me");
  let nextListing = listing;
  if (["home", "inbox", "collections"].includes(kind))
    nextListing = await loadWorkspace(kind, api);
  else if (kind === "tools")
    nextListing = { trash: (await api("/api/portal/trash")).items };
  else if (["bookmark", "article", "movie", "mood"].includes(kind))
    nextListing = await api(
      "/api/portal/items?" +
        new URLSearchParams({
          kind,
          scope,
          q: query,
          sort,
          offset: String(offset),
          audience,
        }),
    );
  else if (kind === "search")
    nextListing = await api("/api/portal/searches?offset=" + offset);
  else if (["links", "online"].includes(kind))
    nextListing = await api("/api/portal/" + kind);
  if (version !== loadVersion || token() !== credential) return;
  if (
    ["inbox", "collections"].includes(kind) &&
    nextListing.total !== undefined &&
    nextListing.offset > 0 &&
    nextListing.offset >= nextListing.total
  ) {
    const current = new URL(location.href);
    current.searchParams.set(
      "offset",
      String(Math.max(0, Math.floor((nextListing.total - 1) / 20) * 20)),
    );
    history.replaceState(null, "", current);
    return load();
  }
  me = nextMe;
  listing = nextListing;
  loadFailed = false;
  if (
    !["home", "inbox", "collections"].includes(kind) &&
    listing.total !== undefined &&
    offset > 0 &&
    offset >= listing.total
  ) {
    offset = Math.max(0, Math.floor((listing.total - 1) / 20) * 20);
    state();
    return load();
  }
  const focused = root.contains(document.activeElement);
  render();
  if (kind === "home")
    void hydrateHome(
      api,
      () => version === loadVersion && credential === token(),
    );
  if (focused && !root.contains(document.activeElement))
    focusHeading(root.querySelector("main")!);
  const incoming = new URL(location.href);
  if (incoming.searchParams.has("captureUrl")) {
    kind = "bookmark";
    editor({
      id: crypto.randomUUID(),
      kind,
      title:
        incoming.searchParams.get("captureTitle") ||
        incoming.searchParams.get("captureUrl"),
      url: incoming.searchParams.get("captureUrl"),
      scope: "personal",
      visibility: "private",
      tags: [],
      notes: "",
      rating: 0,
      watched: 0,
      wishlist: false,
      mood: "calm",
    });
    incoming.searchParams.delete("captureUrl");
    incoming.searchParams.delete("captureTitle");
    history.replaceState(null, "", incoming);
  }
}
async function run(
  job: () => Promise<void>,
  blocking = true,
  source?: string,
) {
  if (busy && blocking) return;
  if (blocking) busy = true;
  const finish = pendingUI(root, blocking);
  try {
    await job();
  } catch (e) {
    notice = errorMessage(e);
    if (!me && token()) {
      // First load failed: show one error with a retry instead of a placeholder.
      loadFailed = true;
      render();
      return;
    }
    // Signed out: the message goes under the form that was sent.
    const form = me
      ? null
      : root.querySelector<HTMLFormElement>(`form[data-form="${source}"]`);
    if (form) {
      form.querySelector("[role=alert]")?.remove();
      const error = document.createElement("p");
      error.setAttribute("role", "alert");
      error.textContent = notice;
      form.querySelector("button")!.before(error);
      const field = form.querySelector<HTMLInputElement>("input[type=password]");
      field?.setAttribute("aria-invalid", "true");
      error.scrollIntoView({ block: "nearest" });
      // The form is still locked here; it is released when run() finishes.
      queueMicrotask(() => field?.focus({ preventScroll: true }));
      return;
    }
    const editing = document.querySelector<HTMLDialogElement>("#editor[open]");
    if (me && !editing) announce(notice, true);
    const el = document.getElementById("notice");
    if (el && !editing) {
      el.className = "error";
      el.textContent = notice;
    }
    const dialog = document.getElementById("editor") as HTMLDialogElement;
    if (dialog?.open) {
      let error = dialog.querySelector<HTMLElement>("[role=alert]");
      if (!error) {
        error = document.createElement("p");
        error.setAttribute("role", "alert");
        dialog.querySelector(".heading, h2")!.after(error);
      }
      error.textContent = notice;
      dialog
        .querySelectorAll("[data-field-error]")
        .forEach((el) => el.remove());
      dialog.querySelectorAll("[aria-invalid]").forEach((el) => {
        el.removeAttribute("aria-invalid");
        el.removeAttribute("aria-describedby");
      });
      const fields = (e as { fields?: Record<string, string> }).fields ?? {};
      for (const [name, text] of Object.entries(fields)) {
        if (!/^[a-z]+$/.test(name)) continue;
        const field = dialog.querySelector<HTMLElement>(`[name="${name}"]`);
        if (!field) continue;
        const detail = document.createElement("span");
        detail.id = `field-error-${name}`;
        detail.dataset.fieldError = "";
        detail.className = "field-error";
        detail.textContent = text;
        field.setAttribute("aria-invalid", "true");
        field.setAttribute("aria-describedby", detail.id);
        field.after(detail);
      }
      queueMicrotask(() =>
        dialog.querySelector<HTMLElement>("[aria-invalid]")?.focus(),
      );
    }
  } finally {
    if (blocking) busy = false;
    finish();
  }
}
async function external(path: string, body?: unknown) {
  const popup = window.open("", "_blank");
  if (popup) popup.opener = null;
  try {
    const result = await api(path, "POST", body);
    if (popup) popup.location.href = result.url;
    else notice = "瀏覽器阻擋新分頁，請允許彈出視窗後重試。";
  } catch (e) {
    popup?.close();
    throw e;
  }
}
function download(value: Blob, name: string) {
  const url = URL.createObjectURL(value),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
root.addEventListener("submit", (event) => {
  const form = event.target as HTMLFormElement;
  if (form.dataset.workspaceForm) return;
  event.preventDefault();
  noticeTone = "";
  const fields = new FormData(form),
    input = Object.fromEntries(fields) as Record<string, string>;
  void run(async () => {
    notice = "";
    switch (form.dataset.form) {
      case "login": {
        // Not through api(): a wrong password must leave the typed values in place.
        const response = await fetch("/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
          signal: AbortSignal.timeout(20000),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok)
          throw Error(result.error ?? `HTTP ${response.status}`);
        sessionStorage.setItem("myzilla-token", result.token);
        break;
      }
      case "unlock":
        sessionStorage.setItem("myzilla-token", input.token.trim());
        break;
      case "find":
        query = input.query;
        offset = 0;
        if (!["bookmark", "article", "movie", "mood"].includes(kind))
          kind = "bookmark";
        state();
        break;
      case "search":
        await external("/api/portal/search", input);
        kind = "search";
        offset = 0;
        state();
        break;
      case "save": {
        const payload = {
          ...editing,
          ...input,
          tags: input.tags
            .split(/[,，]/)
            .map((t) => t.trim())
            .filter(Boolean),
          rating: Number(input.rating ?? 0),
          watched: Number(input.watched ?? 0),
          wishlist: input.wishlist === "on",
        };
        await api("/api/portal/items/" + editing.id, "PUT", payload);
        clearDirty(root);
        (document.getElementById("editor") as HTMLDialogElement).close();
        notice = "已儲存";
        noticeTone = "success";
        announce(notice);
        break;
      }
      case "link": {
        const result = await api(
          "/api/portal/items/" + input.id + "/link",
          "POST",
          { days: Number(input.days) },
        );
        (document.getElementById("editor") as HTMLDialogElement).close();
        const shared = listing.items?.find((row: any) => row.id === input.id);
        shareInfo = `開啟「${esc(shared?.title ?? "")}」，${esc(dayLabel(Date.now() + Number(input.days) * 86400000))}到期`;
        notice = "分享連結（請複製保存）：" + location.origin + result.path;
        break;
      }
      case "import": {
        const file = fields.get("file") as File;
        const backup = JSON.parse(await file.text());
        if (backup.version !== 1 || !Array.isArray(backup.items))
          throw Error("請選擇 MyZilla JSON 備份");
        const existing = await api("/api/portal/export");
        const ids = new Set(existing.items.map((i: any) => i.id));
        const replace = backup.items.filter(
          (i: any) => i && ids.has(i.id),
        ).length;
        const shared = backup.items.filter(
          (i: any) => i?.visibility === "friends",
        ).length;
        if (
          !(await confirmAction(
            "確認匯入收藏",
            `共 ${backup.items.length} 筆，其中 ${replace} 筆會更新現有項目，${shared} 筆會分享給已接受的朋友。匯入不會刪除其他收藏。`,
            "開始匯入",
            false,
          ))
        )
          return;
        cancelImport = false;
        const cancel = document.createElement("button");
        cancel.type = "button";
        cancel.textContent = "停止匯入";
        cancel.dataset.cancelImport = "";
        cancel.className = "button";
        const importForm = root.querySelector('form[data-form="import"]');
        if (importForm) importForm.after(cancel);
        else document.getElementById("notice")!.after(cancel);
        const progress = document.getElementById("notice");
        if (progress)
          progress.textContent = `匯入進度 0/${backup.items.length}`;
        const bar = document.createElement("progress");
        bar.max = backup.items.length;
        bar.value = 0;
        bar.className = "import-progress";
        bar.setAttribute("aria-label", "匯入進度");
        cancel.before(bar);
        let accepted = 0,
          rejected = 0;
        const errors: string[] = [];
        for (const item of backup.items) {
          if (cancelImport) break;
          try {
            await api(
              "/api/portal/items/" + encodeURIComponent(item?.id ?? ""),
              "PUT",
              item,
            );
            accepted++;
          } catch (e) {
            rejected++;
            errors.push(
              `${accepted + rejected}: ${e instanceof Error ? e.message : "失敗"}`,
            );
          }
          const el = document.getElementById("notice");
          if (el)
            el.textContent = `匯入進度 ${accepted + rejected}/${backup.items.length}`;
          bar.value = accepted + rejected;
        }
        cancel.remove();
        bar.remove();
        noticeTone = rejected || cancelImport ? "" : "success";
        const left = backup.items.length - accepted - rejected;
        notice =
          `${cancelImport ? "匯入已停止，" : ""}已匯入 ${accepted} 筆。` +
          (rejected
            ? `${rejected} 筆格式有誤，沒有匯入，原因已存成檔案下載。`
            : "") +
          (left ? `還有 ${left} 筆沒有處理。` : "") +
          "再次匯入同一份檔案只會更新，不會重複新增。";
        if (errors.length)
          download(
            new Blob([JSON.stringify(errors, null, 2)], {
              type: "application/json",
            }),
            "myzilla-import-errors.json",
          );
        break;
      }
    }
    await load();
  }, true, form.dataset.form);
});
root.addEventListener("click", (event) => {
  const target = event.target as HTMLElement;
  const opened = target.closest<HTMLElement>("[data-open-id]");
  if (opened)
    void api(`/api/portal/items/${opened.dataset.openId}/open`, "POST")
      .then(() => {
        // Only the count changes: redrawing the page could drop an open editor.
        const item = listing.items?.find((i: any) => i.id === opened.dataset.openId);
        const meta = opened.closest(".item")?.querySelector(".item-meta");
        if (!item || !meta) return;
        item.clicks++;
        item.lastUsed = Date.now();
        const row = document.createElement("template");
        row.innerHTML = itemMarkup(item);
        meta.replaceWith(row.content.querySelector(".item-meta")!);
      })
      .catch(() => undefined);
  if (target.closest("[data-cancel-import]")) {
    cancelImport = true;
    return;
  }
  const link = (event.target as HTMLElement).closest<HTMLAnchorElement>(
    'a[href^="#"]',
  );
  if (
    link &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.shiftKey &&
    !event.altKey
  ) {
    if (!Object.hasOwn(labels, link.hash.slice(1))) return;
    event.preventDefault();
    if (busy) return;
    kind = link.hash.slice(1);
    offset = 0;
    // A search or filter belongs to the page it was typed on.
    query = "";
    scope = "all";
    audience = "mine";
    sort = defaultSort();
    notice = "";
    noticeTone = "";
    state();
    void run(load, false);
    return;
  }
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>(
    "button[data-action]",
  );
  if (!button) return;
  const id = button.dataset.id,
    action = button.dataset.action,
    item = listing.items?.find((row: any) => row.id === id);
  if (action === "filters") {
    filtersOpen = button.getAttribute("aria-expanded") !== "true";
    button.setAttribute("aria-expanded", String(filtersOpen));
    return;
  }
  if (action === "new") {
    editor();
    return;
  }
  if (action === "edit") {
    editor(item);
    return;
  }
  if (action === "close") {
    const dialog = document.getElementById("editor") as HTMLDialogElement;
    void discardChanges(dialog).then((ok) => {
      if (ok) {
        clearDirty(dialog);
        dialog.close();
      }
    });
    return;
  }
  if (action === "link") {
    const dialog = document.getElementById("editor") as HTMLDialogElement;
    dialog.innerHTML = `<form data-form="link"><h2>建立分享連結</h2><p>持有連結的人都能開啟「${esc(item.title)}」的網址，看不到你的筆記與其他收藏。<a href="/help.html#sharing" target="_blank" rel="noopener noreferrer">分享範圍說明 ↗</a></p><input type="hidden" name="id" value="${id}"><label>有效期<select name="days">${options({ "1": "1 天", "7": "7 天", "30": "30 天" }, "7")}</select></label><div class="actions dialog-actions"><button type="button" data-action="close">取消</button><button class="primary">建立連結</button></div></form>`;
    dialog.showModal();
    return;
  }
  if (action === "retry-load") {
    loadFailed = false;
    notice = "";
    render();
    void run(load, false);
    return;
  }
  void run(async () => {
    notice = "";
    switch (action) {
      case "restore":
        await api("/api/portal/trash/" + id + "/restore", "POST");
        notice = "收藏已復原";
        announce(notice);
        break;
      case "clear-filters":
        query = "";
        scope = "all";
        audience = "mine";
        offset = 0;
        state();
        break;
      case "logout":
        await api("/api/community/logout", "POST");
        sessionStorage.removeItem("myzilla-token");
        break;
      case "movie-summary": {
        const value = await api("/api/portal/items/" + id + "/movie-summary");
        const dialog = document.getElementById("editor") as HTMLDialogElement;
        dialog.innerHTML = `<h2>朋友觀影概況：${esc(item.title)}</h2><p>${value.people} 人收藏此片 · ${value.rated ? `${value.rated} 人評分 · 平均 ${value.average}/10` : "還沒有人評分"}</p><p>${value.watchedPeople} 人看過，共 ${value.watchedTotal} 次 · ${value.wishlist} 人列入願望清單 · ${value.collections} 人登記收藏媒體</p><p class="note">只計自己及已接受朋友主動分享的電影，每人採最新一筆。${item.url ? "網址相同才算同一部。" : "雙方都沒填網址、片名相同才算同一部。"}</p><div class="actions dialog-actions"><button data-action="close">關閉</button></div>`;
        dialog.showModal();
        return;
      }
      case "open":
        await external("/api/portal/items/" + id + "/open");
        break;
      case "delete":
        if (
          !(await confirmAction(
            `刪除「${item.title}」？`,
            "收藏可在 10 分鐘內復原，但已建立的分享連結會永久失效。",
            "刪除收藏",
          ))
        )
          return;
        await api("/api/portal/items/" + id, "DELETE");
        announce("收藏已刪除；原分享連結已失效。", false, {
          label: "復原收藏",
          run: async () => {
            await api("/api/portal/trash/" + id + "/restore", "POST");
            await load();
          },
        });
        break;
      case "delete-search":
        if (
          !(await confirmAction(
            "刪除這筆搜尋紀錄？",
            `「${item.query}」的搜尋次數也會一併移除，無法復原。`,
            "刪除紀錄",
          ))
        )
          return;
        await api("/api/portal/searches/" + id, "DELETE");
        break;
      case "search-again":
        await external("/api/portal/search", {
          engine: item.engine,
          query: item.query,
        });
        break;
      case "revoke":
        if (
          !(await confirmAction(
            "撤銷分享連結？",
            "持有原連結的人將無法使用。你可以另建新連結，但無法恢復這個網址。",
            "撤銷連結",
          ))
        )
          return;
        await api("/api/portal/links/" + id, "DELETE");
        notice = "連結已撤銷";
        break;
      case "previous":
        offset = Math.max(0, offset - 20);
        state();
        break;
      case "next":
        offset += 20;
        state();
        break;
      case "export":
        download(
          new Blob([JSON.stringify(await api("/api/portal/export"), null, 2)], {
            type: "application/json",
          }),
          "myzilla-collections.json",
        );
        announce("已下載收藏備份");
        return;
      case "rss": {
        const credential = token();
        let feed =
          feedCache?.credential === credential ? feedCache.blob : undefined;
        if (!feed) {
          const r = await fetch("/api/portal/feed", {
            headers: { Authorization: `Bearer ${credential}` },
            signal: AbortSignal.timeout(20000),
            redirect: "error",
          });
          if (!r.ok) throw Error("RSS 匯出失敗");
          feed = await r.blob();
          if (credential === token()) feedCache = { credential, blob: feed };
        }
        download(feed, "myzilla-bookmarks.rss");
        announce("已下載私人 RSS");
        return;
      }
    }
    await load();
  });
});
root.addEventListener("change", (event) => {
  const target = event.target as HTMLSelectElement;
  if ((target as unknown as HTMLInputElement).type === "file") {
    const name = (target as unknown as HTMLInputElement).files?.[0]?.name;
    const label = target.closest("label")?.querySelector("[data-file-name]");
    if (label) label.textContent = name ?? "尚未選擇檔案";
    target.closest("form")!.querySelector("button")!.disabled = !name;
    return;
  }
  if (!["scope", "sort", "audience", "online-opt"].includes(target.id)) return;
  void run(async () => {
    if (target.id === "scope") scope = target.value;
    else if (target.id === "sort") sort = target.value;
    else if (target.id === "audience") audience = target.value;
    else if (target.id === "online-opt") {
      await api("/api/portal/preferences", "PUT", {
        online: (target as unknown as HTMLInputElement).checked,
      });
    } else return;
    offset = 0;
    state();
    await load();
  });
});
const restore = async () => {
  if (restoring || location.href === renderedURL) return;
  restoring = true;
  if (!(await discardChanges(root))) {
    history.replaceState(null, "", renderedURL);
    restoring = false;
    return;
  }
  clearDirty(root);
  params = new URL(location.href).searchParams;
  scope = params.get("scope") ?? "all";
  query = params.get("q") ?? "";
  offset = Math.max(0, Number(params.get("offset")) || 0);
  audience = params.get("audience") === "friends" ? "friends" : "mine";
  kind = Object.hasOwn(labels, location.hash.slice(1))
    ? location.hash.slice(1)
    : "home";
  sort = params.get("sort") ?? defaultSort();
  await run(load, false);
  restoring = false;
};
addEventListener("popstate", restore);
addEventListener("hashchange", restore);
// Asked even when signed in: signing out or an expired key returns to the entry.
void fetch("/auth/google/config")
    .then((r) => r.json())
    .then((config) => {
      googleEnabled = !!config.enabled;
      root
        .querySelector("[data-google-login]")
        ?.toggleAttribute("hidden", !googleEnabled);
    })
    .catch(() => undefined);
installCapture(api, load);
installWorkspace(root, api, load, () => listing);
render();
void run(load, false);
