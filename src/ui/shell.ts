import { icon, type IconName } from "./icons";

// Every page shares one frame: a grouped sidebar on wide screens, a bottom tab
// bar plus a menu sheet on phones, and a plain top bar for signed-out visitors.
export type Section =
  | "home"
  | "overview"
  | "history"
  | "insights"
  | "recap"
  | "inbox"
  | "collections"
  | "bookmark"
  | "article"
  | "movie"
  | "mood"
  | "search"
  | "links"
  | "online"
  | "tools"
  | "settings"
  | "community"
  | "help";
type Page = "portal" | "dashboard" | "community" | "help";
interface ShellOptions {
  page: Page;
  active: Section;
  // Signed-in name and sign-out control, owned by the page that handles them.
  account?: string;
  extension?: boolean;
  signedOut?: boolean;
  // The sign-in page itself does not repeat the sign-in link.
  login?: boolean;
}
type Item = [Section, string, IconName];
const dashboardViews = new Set<Section>([
  "overview",
  "history",
  "insights",
  "recap",
  "settings",
]);
const groups: [string, Item[]][] = [
  ["", [["home", "今天", "home"]]],
  [
    "瀏覽紀錄",
    [
      ["overview", "總覽", "grid"],
      ["history", "歷史", "clock"],
      ["insights", "洞察", "compass"],
      ["recap", "停留時間", "chart"],
    ],
  ],
  [
    "整理",
    [
      ["inbox", "待整理", "inbox"],
      ["collections", "主題選集", "layers"],
    ],
  ],
  [
    "收藏",
    [
      ["bookmark", "我的網址", "bookmark"],
      ["article", "我的網摘", "article"],
      ["movie", "我的電影", "movie"],
      ["mood", "我的心情", "heart"],
    ],
  ],
  [
    "工具",
    [
      ["search", "搜尋紀錄", "search"],
      ["links", "短網址管理", "link"],
      ["online", "線上使用者", "users"],
      ["tools", "備份與還原", "download"],
    ],
  ],
];
const footer: Item[] = [
  ["settings", "匯入與設定", "settings"],
  ["community", "帳號與朋友", "users"],
  ["help", "使用說明", "help"],
];
// Phones: four destinations and the full menu; each covers a group above.
const tabs: [Section, string, IconName, Section[]][] = [
  ["home", "今天", "home", ["home"]],
  ["overview", "瀏覽", "clock", ["overview", "history", "insights", "recap"]],
  ["bookmark", "收藏", "bookmark", ["bookmark", "article", "movie", "mood"]],
  ["inbox", "整理", "layers", ["inbox", "collections"]],
];
export function siteHeader({
  page,
  active,
  account = "",
  extension = false,
  signedOut = false,
  login = true,
}: ShellOptions) {
  const address = (id: Section) => {
    if (id === "help") return "/help.html";
    if (id === "community") return "/community.html";
    if (dashboardViews.has(id))
      return page === "dashboard" ? `#${id}` : `/dashboard.html#${id}`;
    return page === "portal" ? `#${id}` : `/#${id}`;
  };
  const link = ([id, label, name]: Item) =>
    `<a href="${address(id)}" data-section="${id}" ${page === "dashboard" && dashboardViews.has(id) ? `data-view="${id}"` : ""} ${active === id ? 'aria-current="page"' : ""}>${icon(name)}<span>${label}</span></a>`;
  const shown = extension
    ? groups.filter(([label]) => label === "瀏覽紀錄")
    : groups;
  const bottom = extension ? footer.slice(0, 1) : footer;
  const quick = extension
    ? [...groups[1][1], ["settings", "設定", "settings"] as Item].map(link)
    : [
        ...tabs.map(
          ([id, label, name, covers]) =>
            `<a href="${address(id)}" data-covers="${covers.join(" ")}" ${page === "dashboard" && dashboardViews.has(id) ? `data-tab-view="${id}"` : ""} ${covers.includes(active) ? 'aria-current="page"' : ""}>${icon(name)}<span>${label}</span></a>`,
        ),
        `<button type="button" class="nav-toggle${tabs.some((t) => t[3].includes(active)) ? "" : " current"}" data-nav-toggle aria-expanded="false" aria-controls="app-side">${icon("menu")}<span>選單</span></button>`,
      ];
  const brand = (href: string) =>
    `<a class="app-wordmark" href="${href}"><img src="./myzilla-mark.svg" width="40" height="30" alt=""><strong>MyZilla</strong></a>`;
  const start = extension ? "#overview" : "/";
  return `<div class="app-header${signedOut ? " signed-out" : ""}${extension ? " in-extension" : ""}">
<header class="app-topbar"><div class="app-topbar-inner">${brand(start)}<div class="app-topbar-actions">${extension ? "" : `<a class="topbar-help" href="/help.html" ${active === "help" ? 'aria-current="page"' : ""}>使用說明</a>${login ? '<a class="button primary topbar-login" href="/community.html">登入</a>' : ""}`}<a class="topbar-search" href="${address("history")}" ${page === "dashboard" ? 'data-view="history"' : ""} aria-label="搜尋瀏覽紀錄">${icon("search")}</a></div></div></header>
<div class="app-scrim" data-nav-close></div>
<div class="app-side" id="app-side"><div class="app-side-head">${brand(start)}<button type="button" class="nav-close" data-nav-close aria-label="關閉選單">${icon("close")}</button></div>
<nav id="primary-nav" class="app-nav" aria-label="主要導覽">${shown
    .map(
      ([label, items]) =>
        `<div class="nav-group">${label ? `<span class="nav-label">${label}</span>` : ""}${items.map(link).join("")}</div>`,
    )
    .join(
      "",
    )}<div class="nav-group nav-foot">${bottom.map(link).join("")}</div></nav>
${account ? `<div class="app-account">${account}</div>` : ""}</div>
<nav class="tab-bar" aria-label="快速導覽">${quick.join("")}</nav></div>`;
}
const shortLabels: Partial<Record<Section, string>> = {
  search: "搜尋",
  links: "短網址",
  online: "線上",
  tools: "備份",
};
// The page that is open inside a group, for phones where the sidebar is hidden.
export function sectionTabs(active: Section, label: string) {
  const group = groups.find(([, items]) => items.some(([id]) => id === active));
  if (!group || group[1].length < 2) return "";
  return `<nav class="section-tabs" aria-label="${label}">${group[1]
    .map(
      ([id, name]) =>
        `<a href="#${id}" ${id === active ? 'aria-current="page"' : ""}>${shortLabels[id] ?? name.replace("我的", "")}</a>`,
    )
    .join("")}</nav>`;
}
export function siteFooter() {
  return '<footer class="site-footer"><span>MyZilla</span><span>私人內容只有自己看得到</span></footer>';
}
