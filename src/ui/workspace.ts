import { pageLabel, recentPages } from "../shared/page-label";
import {
  dayLabel,
  displayUrl,
  minuteFormat,
  recentTime,
  shortUrl,
} from "./format";
import { favicon } from "./favicons";
import { icon } from "./icons";
import { address, startGuide } from "./rows";
import { arrangeTopics } from "./personal-insights";
import { webUrl } from "../shared/model";
import { engines } from "../portal/model";
import {
  captureButton,
  chooseDestination,
  dialogActions,
  dialogJob,
  modal,
  rowActions,
  topicLink,
  type Api,
} from "./curation";
import {
  escapeText as esc,
  announce,
  errorMessage,
  confirmAction,
  clearDirty,
} from "./ux";
const prefix = "/api/curation/collections/";
const end = () => Math.ceil(Date.now() / 86400000) * 86400000;
const href = (kind: string, values: Record<string, string> = {}) =>
  `/?${new URLSearchParams(values)}#${kind}`;
const action = (name: string, label: string, id = "", extra = "") =>
  `<button type="button" data-ws="${name}" data-id="${esc(id)}" ${extra}>${label}</button>`;
const pager = (
  offset: number,
  total: number,
  kind: string,
  p: URLSearchParams,
) =>
  total <= 20 && !offset
    ? ""
    : `<div class="pagination">${offset ? `<a class="button" href="${esc(href(kind, { ...Object.fromEntries(p), offset: String(Math.max(0, offset - 20)) }))}">上一頁</a>` : ""}<span>${total ? offset + 1 : 0}–${Math.min(offset + 20, total)} / ${total}</span>${offset + 20 < total ? `<a class="button" href="${esc(href(kind, { ...Object.fromEntries(p), offset: String(offset + 20) }))}">下一頁</a>` : ""}</div>`;
const pageHead = (title: string, text = "", actions = "") =>
  `<div class="page-head"><div><h1>${title}</h1>${text ? `<p>${text}</p>` : ""}</div>${actions ? `<div class="actions">${actions}</div>` : ""}</div>`;
// Who can see a collection, in the words used across the app.
const audienceLabel = (v: any) =>
  v.role === "editor"
    ? ["users", "共同編輯"]
    : v.role === "reader"
      ? ["users", `${v.owner} 分享`]
      : v.visibility === "friends"
        ? ["users", "朋友可見"]
        : ["lock", "私人選集"];
const audienceBadge = (v: any) => {
  const [name, label] = audienceLabel(v);
  return `<span class="visibility ${name === "lock" ? "private" : "shared"}">${icon(name as "lock" | "users")}${esc(label)}</span>`;
};
const card = (v: any) =>
  v.archived
    ? `<article class="collection-card archived"><h2>${esc(v.title)}</h2><p>${v.count} 個連結 · 已封存</p>${action("restore-collection", "復原為私人選集", v.id)}</article>`
    : `<a class="collection-card" href="${href("collections", { collection: v.id })}"><h2>${esc(v.title)}</h2><p>${esc(v.description || "把值得留下的連結放在一起。")}</p>${v.tags.length ? `<span class="tags">${v.tags.map((t: string) => `<span class="tag">${esc(t)}</span>`).join("")}</span>` : ""}<span class="collection-foot">${audienceBadge(v)}<small>${v.count} 個連結 · ${dayLabel(v.updated)}更新</small></span></a>`;
// The same collection as one line, for the home page.
const collectionRow = (v: any) =>
  `<a class="mini-row" href="${href("collections", { collection: v.id })}"><strong>${esc(v.title)}</strong><small>${v.count} 個連結 · ${esc(audienceLabel(v)[1])}</small></a>`;
// Date and search need no data, so they are ready before anything has loaded.
const homeTop = () =>
  `<div class="home-top"><h1>今天<small>${esc(new Date().toLocaleDateString("zh-TW", { month: "long", day: "numeric", weekday: "long" }))}</small></h1><form class="home-search" data-workspace-form="home-search"><label><span class="sr-only">搜尋關鍵字</span><input name="q" type="search" required maxlength="2000" placeholder="找一篇看過的文章，或開始新的搜尋"></label><label class="search-destination"><span class="sr-only">搜尋範圍</span><select name="where"><option value="history">我的瀏覽紀錄</option><optgroup label="搜尋網站">${Object.entries(engines)
      .map(
        ([id, value]) => `<option value="${id}">${esc(value.label)}</option>`,
      )
      .join(
        "",
      )}</optgroup></select></label><button class="primary">${icon("search")}<span>搜尋</span></button></form></div>`;
// Home while it loads: the real search, then blocks where the sections will be.
export function homeLoading() {
  const block = (title: string, rows: number, extra = "") =>
    `<section class="home-section"><div class="heading"><h2>${title}</h2></div><div class="skeleton ${extra}">${'<div><i></i><span><b></b><b></b></span></div>'.repeat(rows)}</div></section>`;
  return `<div class="daily-home">${homeTop()}<p class="sr-only" role="status">正在讀取內容</p><div class="home-columns" aria-hidden="true"><div class="home-main">${block("常用收藏", 8, "tiles")}${block("接著上次看", 6)}</div><div class="home-digest"><div class="skeleton plain">${"<div><span><b></b><b></b></span></div>".repeat(3)}</div></div><div class="home-aside">${block("待整理", 3)}</div></div></div>`;
}
export async function hydrateHome(api: Api, valid: () => boolean) {
  const target = document.querySelector<HTMLElement>("[data-home-insights]");
  if (!target) return;
  try {
    const data = await api(`/api/insights?from=0&to=${end()}&limit=12`);
    if (!valid() || !target.isConnected) return;
    const topics = arrangeTopics(data.topics ?? [], data.intersections ?? [])
      .filter((t) => t.mode !== "work" && !t.under)
      .slice(0, 3);
    target.innerHTML = topics.length
      ? `<div class="list">${topics
          .map(
            (t: any) =>
              `<article class="topic-preview"><h3>${esc(t.name)}</h3><p>看過 ${t.days} 天，共 ${t.pages} 個頁面</p>${topicLink(t.id, t.name)}</article>`,
          )
          .join("")}</div>`
      : '<div class="empty"><p>不同日期的內容累積後，這裡會出現主題。</p><a class="button" href="/dashboard.html#history">先從歷史挑選</a></div>';
    const revisit = data.highlights?.long;
    if (revisit && pageLabel(revisit).specific)
      target.insertAdjacentHTML(
        "beforeend",
        `<h3 class="revisit-title">值得再打開</h3><div class="list"><article class="resume-card">${favicon(revisit.url)}<div><h3><a href="${esc(revisit.url)}" target="_blank" rel="noopener noreferrer" data-favicon-checked="true">${esc(revisit.title || revisit.url)}</a></h3><span class="resume-domain">曾在 ${revisit.months} 個月份、${revisit.days} 個不同日期回訪</span></div>${rowActions(revisit)}</article></div>`,
      );
  } catch (e) {
    if (valid() && target.isConnected)
      target.innerHTML = `<p role="alert">${esc(errorMessage(e))} ${action("retry", "重試")}</p>`;
  }
}
// Short form of the AI weekly digest; the full text and its evidence live on the dashboard overview.
function homeDigest(d: any, enabled: boolean) {
  if (!d) return "";
  const day = (n: number) =>
    new Date(n).toLocaleDateString("zh-TW", {
      month: "numeric",
      day: "numeric",
    });
  return `<section class="home-digest"><h2>${icon("spark")}${enabled ? "本週回顧" : "最後一份回顧"}</h2>${enabled ? "" : "<p class=\"note\"><strong>AI 週回顧已關閉</strong>，不會再更新。</p>"}<p class="home-digest-headline">${esc(d.headline)}</p><div class="home-digest-more"><ul>${d.observations.map((o: any) => `<li>${esc(o.title)}</li>`).join("")}</ul>${d.threads.length ? `<p class="home-digest-threads"><strong>值得繼續</strong>${d.threads.map((t: any) => esc(t.title)).join("、")}</p>` : ""}</div><p class="note">${day(d.from)}–${day(d.to - 1)}，${d.created ? `${day(d.created)} ` : ""}由外部 AI 整理，不讀內文。<a href="/help.html#insights">如何產生？</a></p><a class="button" href="/dashboard.html#overview">看完整回顧與依據</a></section>`;
}
export async function loadWorkspace(kind: string, api: Api) {
  const p = new URL(location.href).searchParams,
    offset = Number(p.get("offset")) || 0,
    q = p.get("q") ?? "";
  if (kind === "home") {
    const results = await Promise.allSettled([
      api("/api/curation/inbox"),
      api("/api/curation/collections"),
      api("/api/curation/collections?audience=friends"),
      api("/api/portal/items?kind=bookmark&sort=clicks"),
      api(`/api/visits?from=0&to=${end()}&offset=0&limit=50`),
      api("/api/digest"),
    ]);
    const [inbox, collections, friends, bookmarks, recent, digest] =
      results.map((r) => (r.status === "fulfilled" ? r.value : null));
    return {
      inbox,
      collections,
      friends,
      bookmarks,
      recent,
      digest: digest?.digest,
      digestEnabled: digest?.enabled !== false,
      failed: results.some((r) => r.status === "rejected"),
    };
  }
  if (kind === "inbox") {
    if (p.has("topic"))
      return {
        evidence: true,
        ...(await api(
          `/api/insights/evidence?from=${encodeURIComponent(p.get("from") ?? "0")}&to=${encodeURIComponent(p.get("to") ?? String(end()))}&topic=${encodeURIComponent(p.get("topic")!)}&zone=${encodeURIComponent(p.get("zone") ?? "Asia/Taipei")}&offset=${offset}`,
        )),
      };
    return api(
      `/api/curation/inbox?status=${encodeURIComponent(p.get("status") ?? "pending")}&offset=${offset}&q=${encodeURIComponent(q)}`,
    );
  }
  if (p.has("collection")) {
    const detail = await api(prefix + encodeURIComponent(p.get("collection")!));
    return {
      detail,
      friends:
        detail.role === "owner"
          ? (await api("/api/community/friends")).friends.filter(
              (f: any) => f.status === "accepted",
            )
          : [],
    };
  }
  return api(
    `/api/curation/collections?audience=${["friends", "archived"].includes(p.get("audience") ?? "") ? p.get("audience") : "mine"}&offset=${offset}&q=${encodeURIComponent(q)}${p.has("owner") ? "&owner=" + encodeURIComponent(p.get("owner")!) : ""}`,
  );
}
export function workspace(kind: string, data: any) {
  const p = new URL(location.href).searchParams;
  const q = () => p.get("q") ?? "";
  const search = (placeholder: string) =>
    `<form data-workspace-form="search" class="workspace-search"><label><span class="sr-only">搜尋</span><input name="q" type="search" maxlength="2000" value="${esc(p.get("q") ?? "")}" placeholder="${placeholder}"></label><button>搜尋</button></form>`;
  if (kind === "home") {
    const { pages: recent, groups } = recentPages<any>(
      data.recent?.visits ?? [],
    );
    const groupedHistory = groups.length
      ? `<div class="unresolved-history"><h3>這些網站沒有留下頁面標題</h3><p class="note">最近 ${data.recent?.visits?.length ?? 0} 筆造訪中，下列網站只有網址，依網站收在一起。</p>${groups
          .map(
            (g) =>
              `<details class="history-group"><summary>${favicon(g.items[0].url)}${esc(g.site)} · ${g.count} 次造訪 · ${g.items.length} 個網址</summary><ul>${g.items
                .map((v) => {
                  const label = pageLabel(v);
                  return `<li><a href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">${esc(label.title)}</a><p class="page-clue">${esc(label.detail)}</p><small>${esc(new Date(v.visitedAt).toLocaleString("zh-TW", minuteFormat))} · ${v.count} 次造訪</small><div class="actions">${captureButton(v, "整理這個連結")}</div></li>`;
                })
                .join("")}</ul></details>`,
          )
          .join("")}</div>`
      : "";
    const blank =
      !data.failed &&
      !data.recent?.visits?.length &&
      !data.bookmarks?.items.length &&
      !data.collections?.items.length &&
      !data.inbox?.items.length;
    const section = (title: string, link: string, body: string, extra = "") =>
      `<section class="home-section ${extra}"><div class="heading"><h2>${title}</h2>${link}</div>${body}</section>`;
    const shortcuts = data.bookmarks?.items.length
      ? `<div class="shortcut-grid">${data.bookmarks.items
          .slice(0, 8)
          .map(
            (v: any) =>
              `<button type="button" class="launch-tile" data-action="open" data-id="${v.id}" title="${esc(shortUrl(v.url))}">${favicon(v.url, true)}<strong>${esc(v.title)}</strong></button>`,
          )
          .join("")}</div>`
      : `<a class="empty shortcut-empty" href="/#bookmark"><strong>把每天會用的網站放在這裡</strong><span>從「我的網址」新增收藏，常開的會排在前面。</span></a>`;
    const resume = recent.length
      ? `<div class="list">${recent
          .map(
            (v: any) =>
              `<article class="resume-card">${favicon(v.url)}<div><h3><a href="${esc(v.url)}" target="_blank" rel="noopener noreferrer" data-favicon-checked="true">${esc(pageLabel(v).title)}</a></h3><span class="resume-domain"><span class="resume-host">${esc(new URL(v.url).hostname.replace(/^www\./, ""))}</span><time datetime="${new Date(v.visitedAt).toISOString()}">${recentTime(v.visitedAt)}</time></span></div>${rowActions({ url: v.url, title: v.title || v.url })}</article>`,
          )
          .join("")}</div>`
      : groups.length
        ? '<p class="empty">最近的紀錄沒有具體內容標題，可展開下方清單查看網址線索。</p>'
        : '<div class="empty"><p>同步瀏覽紀錄後，可以從這裡接著看。</p><a class="button" href="/dashboard.html#settings">設定同步</a></div>';
    const inbox = data.inbox?.items.length
      ? `<div class="mini-list">${data.inbox.items
          .slice(0, 3)
          .map(
            (v: any) =>
              `<div class="mini-row with-action"><strong>${esc(v.title)}</strong>${captureButton(v, "放進選集", "整理")}</div>`,
          )
          .join("")}</div>`
      : '<p class="note">隨手留下的連結會在這裡，想整理時再回來。</p>';
    const own = data.collections?.items.length
      ? `<div class="mini-list">${data.collections.items.slice(0, 3).map(collectionRow).join("")}</div>`
      : `<p class="note">有幾篇想放在一起？為它們建立一份選集。</p>${action("create", "建立主題選集")}`;
    const friends = data.friends?.items.length
      ? `<div class="mini-list">${data.friends.items.slice(0, 3).map(collectionRow).join("")}</div>`
      : '<p class="note">朋友主動分享的選集會出現在這裡。<a href="/community.html#friends">找朋友一起整理</a></p>';
    return `<div data-workspace class="daily-home">${homeTop()}
    ${data.failed ? `<p role="alert">部分內容尚未讀取。${action("retry", "重試")}</p>` : ""}
    ${blank ? startGuide() : `<div class="home-columns"><div class="home-main">${section("常用收藏", '<a href="/#bookmark">管理</a>', shortcuts)}${section("接著上次看", '<a href="/dashboard.html#history">全部歷史</a>', resume + groupedHistory)}${section("持續關注的線索", '<a href="/dashboard.html#insights">全部洞察</a>', '<div data-home-insights aria-label="關注線索"><p class="note">正在整理關注線索，可以先使用上方的入口。</p></div>')}</div>
    ${homeDigest(data.digest, data.digestEnabled)}<div class="home-aside">${section(`待整理${data.inbox?.total ? ` <small>${data.inbox.total}</small>` : ""}`, '<a href="/#inbox">全部</a>', inbox + `<div class="home-more">${action("paste", "加入連結")}</div>`)}${section("繼續整理", '<a href="/#collections">所有選集</a>', own)}${section("朋友正在分享", '<a href="/?audience=friends#collections">探索</a>', friends)}</div></div>`}
</div>`;
  }
  if (kind === "inbox") {
    const status = p.get("status") ?? "pending";
    // Deciding later: buttons on wide rows, one menu on phones.
    const later = (v: any) =>
      data.evidence
        ? ""
        : v.status === "pending"
          ? action("keep", "先保留", v.id) + action("dismiss", "略過", v.id)
          : action("restore", "回到待整理", v.id);
    const row = (v: any, i: number) =>
      `<article class="workspace-item inbox-item"><label class="check"><input type="checkbox" data-pick="${i}"><span class="sr-only">選取 ${esc(v.title)}</span></label>${favicon(v.url)}<div class="item-body"><h2><a href="${esc(v.url)}" target="_blank" rel="noopener noreferrer" data-favicon-checked="true">${esc(pageLabel(v).title)}</a></h2>${pageLabel(v).detail ? `<p class="page-clue">${esc(pageLabel(v).detail)}</p>` : ""}<p class="item-url" title="${esc(displayUrl(v.url))}">${data.evidence ? `看過 ${v.days ?? 1} 天，最近一次${dayLabel(v.last ?? v.at ?? Date.now())}` : `${dayLabel(v.created)}加入`} · ${address(v.url)}</p>${v.note ? `<p class="notes">${esc(v.note)}</p>` : ""}</div><div class="actions">${captureButton(v, "放進選集")}${later(v)}</div><details class="more-menu row-menu"><summary aria-label="更多動作：${esc(v.title)}" title="更多動作">${icon("more")}</summary><div class="menu">${captureButton(v, "放進選集")}${later(v)}</div></details></article>`;
    const blank = data.evidence
      ? '<div class="empty"><p>這個主題在目前期間沒有頁面。</p><a class="button" href="/dashboard.html#insights">回到洞察</a></div>'
      : q()
        ? `<div class="empty"><h2>找不到符合「${esc(q())}」的連結</h2><a class="button" href="${href("inbox", { status })}">清除搜尋</a></div>`
        : status === "pending"
          ? '<div class="empty"><h2>都整理好了</h2><p>從瀏覽歷史挑選頁面，或直接加入連結。</p><a class="button" href="/dashboard.html#history">從瀏覽歷史挑選</a></div>'
          : `<p class="empty">${status === "kept" ? "先保留的連結會放在這裡。" : "略過的連結會放在這裡，可以隨時移回待整理。"}</p>`;
    return `<div data-workspace>${
      data.evidence
        ? `<a class="back-link" href="/dashboard.html#insights">← 回到洞察</a>`
        : ""
    }${pageHead(data.evidence ? esc(p.get("topicName") || "主題") + "：挑選頁面" : "待整理", data.evidence ? "依據你的瀏覽紀錄整理。勾選值得留下的頁面，再加入待整理或選集。" : "先留下，再決定如何整理。略過與保留都不會刪除原始瀏覽紀錄。", data.evidence ? "" : action("paste", "加入連結", "", 'class="primary"'))}${
      data.evidence
        ? ""
        : `<div class="tab-bar-row"><nav class="workspace-tabs" aria-label="整理狀態">${[
            ["pending", "待處理"],
            ["kept", "已保留"],
            ["dismissed", "已略過"],
          ]
            .map(
              ([id, label]) =>
                `<a href="${href("inbox", { status: id })}" ${id === status ? 'aria-current="page"' : ""}>${label}</a>`,
            )
            .join("")}</nav>${search("標題、網址或筆記")}</div>`
    }${data.items.length ? `<div class="list"><div class="selection-bar"><label class="check"><input type="checkbox" data-select-all>本頁全選</label><span data-selection-count>尚未選取</span>${action("collect-selected", "整理已選頁面", "", "disabled")}</div>${data.items.map(row).join("")}</div>` : blank}${pager(data.offset, data.total, kind, p)}</div>`;
  }
  if (data.detail) {
    const d = data.detail,
      editable = d.role !== "reader",
      owner = d.role === "owner";
    const entry = (v: any, i: number) =>
      `<article class="workspace-item"><span class="item-number" aria-hidden="true">${i + 1}</span>${favicon(v.url)}<div class="item-body"><h2><a href="${esc(v.url)}" target="_blank" rel="noopener noreferrer" data-favicon-checked="true">${esc(pageLabel(v).title)}</a></h2>${pageLabel(v).detail ? `<p class="page-clue">${esc(pageLabel(v).detail)}</p>` : ""}<p class="item-url" title="${esc(displayUrl(v.url))}">${esc(shortUrl(v.url))}</p>${v.note ? `<p class="recommendation">${esc(v.note)}</p>` : editable ? '<p class="note">尚未寫下推薦理由。</p>' : ""}</div><div class="actions">${
        editable
          ? `${action("edit-item", v.note ? "改推薦理由" : "寫推薦理由", v.id)}<span class="order-buttons">${action("up", `${icon("up")}<span class="sr-only">上移</span>`, v.id, `title="上移" ${i === 0 ? "disabled" : ""}`)}${action("down", `${icon("down")}<span class="sr-only">下移</span>`, v.id, `title="下移" ${i === d.items.length - 1 ? "disabled" : ""}`)}</span>${action("remove-item", `${icon("trash")}<span class="sr-only">移出選集</span>`, v.id, 'title="移出選集"')}`
          : captureButton(v, "留到我的整理")
      }</div></article>`;
    const side = owner
      ? `<aside class="collection-side" aria-label="權限與分享"><section><h2>一起整理</h2><p class="note">共同編輯的朋友能加入、編排連結及修改推薦理由；只有你能發布分享。</p>${d.members.map((m: any) => `<div class="mini-row with-action"><span><strong>${esc(m.name)}</strong><small>@${esc(m.handle)}</small></span>${action("remove-member", "取消共同編輯", m.id)}</div>`).join("")}<form data-workspace-form="member"><label>邀請朋友<select name="account" required><option value="">選擇已接受的朋友</option>${data.friends
          .filter((f: any) => !d.members.some((m: any) => m.id === f.id))
          .map((f: any) => `<option value="${f.id}">${esc(f.name)}</option>`)
          .join(
            "",
          )}</select></label><button>允許共同編輯</button></form><a href="/community.html#friends">管理朋友</a></section><section><h2>已發布的分享</h2><p class="note">每個連結保留發布當下的內容。之後的修改不會更新舊連結，可在此撤銷。</p>${d.shares.map((s: any) => `<div class="mini-row with-action"><span><strong>${dayLabel(s.created)}發布</strong><small>${dayLabel(s.expires)}到期</small></span>${action("revoke", "撤銷連結", s.id)}</div>`).join("") || "<p>尚未建立分享連結。</p>"}</section></aside>`
      : "";
    return `<div data-workspace><a class="back-link" href="/#collections">← 所有選集</a>${pageHead(
      esc(d.title),
      "",
      `${owner ? action("share", "預覽與分享", "", `class="${d.items.length ? "primary" : ""}"`) : ""}${editable ? action("paste", "加入連結") : ""}${owner ? `<details class="more-menu"><summary aria-label="更多選集動作" title="更多選集動作">${icon("more")}</summary><div class="menu">${action("settings", "編輯介紹與權限")}${action("archive", "封存選集")}</div></details>` : d.role === "editor" ? action("leave", "退出共同編輯") : ""}`,
    )}<div class="collection-about">${d.description ? `<p class="notes">${esc(d.description)}</p>` : ""}<p class="item-meta"><span class="visibility ${d.visibility === "friends" ? "shared" : "private"}">${icon(d.visibility === "friends" ? "users" : "lock")}${d.visibility === "friends" ? "朋友可見" : "私人／指定共同編輯者可見"}</span><span>${owner ? "我的選集" : esc(d.owner) + " 的選集"}</span>${d.tags.map((t: string) => `<span class="tag">${esc(t)}</span>`).join("")}</p></div><div class="collection-columns${side ? "" : " single"}"><section aria-label="選集內容"><div class="heading"><h2>${d.items.length} 個連結</h2>${editable ? '<a href="/#inbox">從待整理挑選</a>' : ""}</div>${d.items.length ? `<div class="list">${d.items.map(entry).join("")}</div>` : `<div class="empty"><p>從歷史、洞察或待整理挑選頁面，放進這份選集。</p>${editable ? '<a class="button" href="/#inbox">從待整理挑選</a>' : ""}</div>`}</section>${side}</div></div>`;
  }
  const audience = p.get("audience") ?? "";
  const from = ["friends", "archived"].includes(audience) ? audience : "mine";
  const blank = q()
    ? `<div class="empty"><h2>找不到符合「${esc(q())}」的選集</h2><a class="button" href="${href("collections", from === "mine" ? {} : { audience: from })}">清除搜尋</a></div>`
    : from === "friends"
      ? '<div class="empty"><p>朋友把選集設為朋友可見後，會出現在這裡。</p><a class="button" href="/community.html#friends">管理朋友</a></div>'
      : from === "archived"
        ? '<p class="empty">沒有已封存的選集。</p>'
        : `<div class="empty"><h2>還沒有選集</h2><p>先從你關心的主題挑幾個連結，寫下為什麼值得看。</p>${action("create", "建立主題選集")}</div>`;
  return `<div data-workspace>${pageHead("主題選集", "把連結串成一份有脈絡的閱讀清單。", action("create", "建立主題選集", "", 'class="primary"'))}<div class="tab-bar-row"><nav class="workspace-tabs" aria-label="選集來源"><a href="/#collections" ${from === "mine" ? 'aria-current="page"' : ""}>我的與共編</a><a href="/?audience=friends#collections" ${from === "friends" ? 'aria-current="page"' : ""}>朋友分享</a><a href="/?audience=archived#collections" ${from === "archived" ? 'aria-current="page"' : ""}>已封存</a></nav>${search("主題、介紹或標籤")}</div>${data.items.length ? `<div class="collection-grid">${data.items.map(card).join("")}</div>` : blank}${pager(data.offset, data.total, kind, p)}</div>`;
}
export function installWorkspace(
  root: HTMLElement,
  api: Api,
  reload: () => Promise<void>,
  current: () => any,
) {
  const refresh = async () => {
    await reload();
  };
  const run = async (job: () => Promise<void>) => {
    try {
      await job();
    } catch (e) {
      announce(errorMessage(e), true);
    }
  };
  function collectionEditor(d?: any) {
    const id = d?.id ?? crypto.randomUUID();
    const dialog = modal(
      d ? "編輯選集" : "建立主題選集",
      `<form><label>選集名稱<input name="title" required maxlength="200" autofocus value="${esc(d?.title)}"></label><label>介紹<textarea name="description" maxlength="10000">${esc(d?.description)}</textarea></label><label>標籤（以逗號分隔）<input name="tags" value="${esc(d?.tags.join(", ") ?? "")}"></label><fieldset class="choice"><legend>誰能看</legend><label><input type="radio" name="visibility" value="private" ${d?.visibility === "friends" ? "" : "checked"}><span><strong>自己與共同編輯者</strong><small>只有你指定的朋友能看與編輯。</small></span></label><label><input type="radio" name="visibility" value="friends" ${d?.visibility === "friends" ? "checked" : ""}><span><strong>所有已接受的朋友</strong><small>朋友會看到標題、介紹、標籤、連結與推薦理由。</small></span></label></fieldset>${dialogActions(`<button class="primary">儲存選集</button>`)}</form>`,
    );
    dialog.querySelector("form")!.onsubmit = (e) => {
      e.preventDefault();
      void dialogJob(dialog, async () => {
        const f = Object.fromEntries(new FormData(e.target as HTMLFormElement));
        await api(prefix + id, "PUT", {
          ...f,
          tags: String(f.tags)
            .split(/[,，]/)
            .map((s) => s.trim())
            .filter(Boolean),
          revision: d?.revision,
        });
        clearDirty(dialog);
        dialog.close();
        location.href = href("collections", { collection: id });
      });
    };
  }
  root.addEventListener("change", (event) => {
    const target = event.target as HTMLInputElement;
    if (target.matches("[data-select-all]"))
      root
        .querySelectorAll<HTMLInputElement>("[data-pick]")
        .forEach((el) => (el.checked = target.checked));
    const picked = root.querySelectorAll("[data-pick]:checked").length;
    const count = root.querySelector("[data-selection-count]");
    if (count)
      count.textContent = picked ? `已選 ${picked} 筆` : "尚未選取";
    const collect = root.querySelector<HTMLButtonElement>(
      '[data-ws="collect-selected"]',
    );
    if (collect) collect.disabled = !picked;
  });
  root.addEventListener("submit", (e) => {
    const form = e.target as HTMLFormElement;
    if (!form.dataset.workspaceForm) return;
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(form)),
      data = current(),
      d = data.detail;
    void run(async () => {
      if (form.dataset.workspaceForm === "home-search") {
        if (fields.where !== "history") {
          const popup = window.open("", "_blank");
          if (popup) popup.opener = null;
          try {
            const result = await api("/api/portal/search", "POST", {
              engine: String(fields.where),
              query: String(fields.q),
            });
            if (popup) popup.location.href = result.url;
            else location.href = result.url;
          } catch (error) {
            popup?.close();
            throw error;
          }
        } else
          location.href =
            "/dashboard.html?" +
            new URLSearchParams({ q: String(fields.q) }) +
            "#history";
        return;
      }
      if (form.dataset.workspaceForm === "search") {
        const u = new URL(location.href);
        u.searchParams.set("q", String(fields.q));
        u.searchParams.delete("offset");
        location.href = u.href;
      }
      if (form.dataset.workspaceForm === "member") {
        await api(prefix + d.id + "/members/" + fields.account, "PUT");
        clearDirty(form);
        await refresh();
        announce("已允許這位朋友共同編輯。");
      }
    });
  });
  root.addEventListener("click", (event) => {
    const b = (event.target as HTMLElement).closest<HTMLButtonElement>(
      "[data-ws]",
    );
    if (!b) return;
    const name = b.dataset.ws,
      id = b.dataset.id,
      data = current(),
      d = data.detail;
    void run(async () => {
      if (name === "retry") {
        await refresh();
        return;
      }
      if (name === "create" || name === "settings") {
        collectionEditor(name === "settings" ? d : undefined);
        return;
      }
      if (name === "collect-selected") {
        const picks = [
          ...root.querySelectorAll<HTMLInputElement>("[data-pick]:checked"),
        ].map((el) => {
          const v = data.items[Number(el.dataset.pick)];
          return {
            url: v.url,
            title: (v.title || v.url).slice(0, 500),
            note: v.note ?? "",
          };
        });
        await chooseDestination(
          api,
          picks,
          refresh,
          new URL(location.href).searchParams.get("topicName") ?? "",
        );
        return;
      }
      if (name === "paste") {
        const dialog = modal(
          "加入連結",
          `<form><label>網址<input name="url" type="url" required maxlength="8000" placeholder="https://" autofocus></label><label>標題<input name="title" required maxlength="500"></label><label>推薦理由（選填）<textarea name="note" maxlength="10000" rows="3"></textarea></label><p class="note">${d ? `加入「${esc(d.title)}」，可見範圍與這份選集相同。` : "先放進待整理，只有自己看得到。"}</p>${dialogActions(`<button class="primary">加入</button>`)}</form>`,
        );
        dialog.querySelector("form")!.onsubmit = (e) => {
          e.preventDefault();
          void dialogJob(dialog, async () => {
            const item = Object.fromEntries(
              new FormData(e.target as HTMLFormElement),
            );
            const result = await api(
              d ? prefix + d.id + "/items" : "/api/curation/capture",
              "POST",
              { items: [item] },
            );
            if (result.rejected) throw Error(result.rejections[0].reason);
            clearDirty(dialog);
            dialog.close();
            await refresh();
            announce(
              result.inserted
                ? "連結已加入。"
                : "這個連結已存在，沒有重複加入。",
            );
          });
        };
        return;
      }
      if (["keep", "dismiss", "restore"].includes(name!)) {
        const item = data.items.find((v: any) => v.id === id),
          before = item.status;
        await api("/api/curation/inbox/" + id, "PATCH", {
          status:
            name === "keep"
              ? "kept"
              : name === "dismiss"
                ? "dismissed"
                : "pending",
        });
        await refresh();
        announce(name === "dismiss" ? "已略過。" : "整理狀態已更新。", false, {
          label: "復原",
          run: async () => {
            await api("/api/curation/inbox/" + id, "PATCH", { status: before });
            await refresh();
          },
        });
        return;
      }
      if (name === "edit-item") {
        const item = d.items.find((v: any) => v.id === id);
        const dialog = modal(
          "寫下推薦理由",
          `<form><label>標題<input name="title" maxlength="500" required value="${esc(item.title)}"></label><label>為什麼值得看<textarea name="note" maxlength="10000" rows="4" autofocus>${esc(item.note)}</textarea></label>${dialogActions(`<button class="primary">儲存推薦理由</button>`)}</form>`,
        );
        dialog.querySelector("form")!.onsubmit = (e) => {
          e.preventDefault();
          void dialogJob(dialog, async () => {
            await api(prefix + d.id + "/items/" + id, "PATCH", {
              ...Object.fromEntries(new FormData(e.target as HTMLFormElement)),
              revision: d.revision,
            });
            clearDirty(dialog);
            dialog.close();
            await refresh();
          });
        };
        return;
      }
      if (name === "up" || name === "down") {
        const ids = d.items.map((v: any) => v.id),
          index = ids.indexOf(id),
          next = index + (name === "up" ? -1 : 1);
        [ids[index], ids[next]] = [ids[next], ids[index]];
        await api(prefix + d.id + "/order", "POST", {
          ids,
          revision: d.revision,
        });
        await refresh();
        return;
      }
      if (name === "remove-item") {
        if (
          !(await confirmAction(
            "移出選集？",
            "原始瀏覽紀錄與待整理清單仍保留。已發布的快照也不會改變。",
            "移出",
          ))
        )
          return;
        await api(
          prefix + d.id + "/items/" + id + "?revision=" + d.revision,
          "DELETE",
        );
        await refresh();
        return;
      }
      if (name === "remove-member" || name === "leave") {
        if (
          !(await confirmAction(
            name === "leave" ? "退出共同編輯？" : "取消共同編輯？",
            "已加入的內容仍會留在選集裡。朋友可見的選集仍能被朋友閱讀。",
            "確認",
          ))
        )
          return;
        const account =
          name === "leave" ? (await api("/api/community/me")).id : id;
        await api(prefix + d.id + "/members/" + account, "DELETE");
        if (name === "leave") location.href = "/#collections";
        else await refresh();
        return;
      }
      if (name === "archive") {
        if (
          !(await confirmAction(
            "封存這份選集？",
            "分享連結與共同編輯權限會撤銷，內容仍保留。可從「已封存」復原為私人選集。",
            "封存選集",
          ))
        )
          return;
        await api(prefix + d.id + "?revision=" + d.revision, "DELETE");
        location.href = href("collections");
        return;
      }
      if (name === "restore-collection") {
        await api(prefix + id + "/restore", "POST");
        await refresh();
        announce("已復原為私人選集。");
        return;
      }
      if (name === "revoke") {
        if (
          !(await confirmAction(
            "撤銷這份分享？",
            "舊連結會立即失效；選集本身仍保留。",
            "撤銷連結",
          ))
        )
          return;
        await api(prefix + d.id + "/shares/" + id, "DELETE");
        await refresh();
        return;
      }
      if (name === "share") {
        const dialog = modal(
          "預覽與分享",
          `<p>持有連結的人能看到下列內容。這份快照不會隨之後的編輯更新；可隨時撤銷。</p><section class="share-preview"><h3>${esc(d.title)}</h3><p>${esc(d.description)}</p><p>${d.tags.map(esc).join(" · ")}</p><ol>${d.items.map((v: any) => `<li><strong>${esc(v.title)}</strong><p class="item-url">${esc(displayUrl(v.url))}</p><p>${esc(v.note)}</p></li>`).join("")}</ol></section><form><label>連結有效期<select name="days"><option value="1">1 天</option><option value="7" selected>7 天</option><option value="30">30 天</option></select></label>${dialogActions(`<button class="primary" ${!d.items.length ? "disabled" : ""}>建立分享連結</button>`)}</form>`,
        );
        dialog.querySelector("form")!.onsubmit = (e) => {
          e.preventDefault();
          void dialogJob(dialog, async () => {
            const result = await api(prefix + d.id + "/share", "POST", {
              days: Number(
                new FormData(e.target as HTMLFormElement).get("days"),
              ),
              revision: d.revision,
            });
            clearDirty(dialog);
            const f = dialog.querySelector("form")!;
            f.innerHTML = `<label>分享連結<input readonly value="${esc(location.origin + result.path)}"></label><button type="button" data-copy>複製連結</button><a href="${esc(result.path)}" target="_blank" rel="noopener noreferrer">開啟分享頁 ↗</a><p>請保存此連結，關閉後不再顯示完整網址。</p>`;
            f.querySelector<HTMLButtonElement>("[data-copy]")!.onclick = () =>
              void dialogJob(dialog, async () => {
                await navigator.clipboard.writeText(
                  location.origin + result.path,
                );
                announce("已複製連結。");
              });
            await refresh();
          });
        };
        return;
      }
    });
  });
}
