import { icon } from "./icons";
import { topicLink } from "./curation";
import { clockTime, dayLabel } from "./format";
import { pageRow } from "./rows";
import {
  errorMessage,
  announce,
  pendingUI,
  clearDirty,
  discardChanges,
  focusHeading,
} from "./ux";
type Api = (path: string, method?: string, body?: unknown) => Promise<any>;
const esc = (s: unknown) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const date = (n: number) => new Date(n).toLocaleDateString("zh-TW");
const empty = (s: string) => `<p class="insight-empty">${s}</p>`;
const evidence = (id: string, label = "查看依據") =>
  `<details class="insight-evidence" data-evidence="${esc(id)}"><summary>${label}</summary><div></div></details>`;
const share = (n: number, all: number) =>
  `${all ? Math.round((n / all) * 100) : 0}%`;
// A shift of a point or two is listed, but not announced as a change of habit.
const minor = (t: any) =>
  t.previous > 0 && t.current > 0 && Math.abs(t.delta) < 3;
const method = (t: any, comparison: any) =>
  `<details class="change-method"><summary>怎麼算的</summary>
      <p>${comparison.anchoredToLatest ? "選「全部」時，從最後一筆紀錄往前算 30 天，再與前 30 天比較。" : "比較所選期間與前一段等長期間。"}同一頁每天只計一次，算出這個主題占所有分析頁面的比例。</p>
      <p>前期（${date(comparison.previousFrom)} 至 ${date(comparison.previousTo - 1)}）${t.previous} / ${comparison.previousUnits}。本期（${date(comparison.from)} 至 ${date(comparison.to - 1)}）${t.current} / ${comparison.currentUnits}。占比變化 ${t.delta > 0 ? "+" : ""}${t.delta} 個百分點。</p>
      <p>只列出兩期合計至少 3 筆，而且占比相差至少 1 個百分點或只在其中一期出現的主題。</p>
    </details>`;
const changeTitle = (t: any) => {
  const name = esc(t.label);
  return minor(t)
    ? `${name} 略${t.delta > 0 ? "增" : "減"}`
    : `${t.previous === 0 ? "最近開始看" : t.current === 0 ? "最近沒再看" : t.delta > 0 ? "最近更常看" : "最近較少看"} ${name}`;
};
function changeText(t: any, comparison: any) {
  return `<h3>${changeTitle(t)}</h3><p>占這一期看過內容的 ${share(t.current, comparison.currentUnits)}，前一期是 ${share(t.previous, comparison.previousUnits)}。</p>`;
}
function changeCard(t: any, comparison: any) {
  const text = minor(t)
    ? `<h3>關注的主題變化不大</h3><p>差最多的是 ${esc(t.label)}，從 ${share(t.previous, comparison.previousUnits)} 到 ${share(t.current, comparison.currentUnits)}。</p>`
    : changeText(t, comparison);
  return `${text}${method(t, comparison)}${evidence(t.id)}`;
}
// Topics found by a title word are stored in lower case; show them as names.
const topicName = (t: any) =>
  t.kind === "term" && t.label === t.original
    ? t.label.replace(/^[a-z]/, (c: string) => c.toUpperCase())
    : t.label;
// Two topics that mostly share their pages read as one: the smaller is listed
// under the larger. The analysis itself is not changed.
export function arrangeTopics(topics: any[], pairs: any[]) {
  const byId = new Map(topics.map((t) => [t.id, t]));
  const under = new Map<string, any>();
  for (const pair of pairs) {
    const [a, b] = pair.id.split(":").map((id: string) => byId.get(id));
    if (!a || !b || pair.pages * 3 < Math.min(a.pages, b.pages) * 2) continue;
    const small =
      a.pages !== b.pages
        ? a.pages < b.pages ? a : b
        : b.kind === "term" ? b : a;
    const large = small === a ? b : a;
    if (!under.has(small.id) && !under.has(large.id) &&
        ![...under.values()].includes(small)) under.set(small.id, large);
  }
  return topics
    .filter((t) => !under.has(t.id))
    .flatMap((t) => [t, ...topics.filter((x) => under.get(x.id) === t)])
    .map((t) => ({ ...t, name: topicName(t), under: under.get(t.id) }));
}
export function personalInsights(api: Api) {
  let query = "",
    current: any,
    version = 0,
    limit = 12,
    offset = 0,
    search = "";
  const sections: Record<string, string> = {
    map: "topics",
    paths: "paths",
    changes: "changes",
    pairs: "intersections",
    long: "longterm",
    // Counted from the report, so it has no pages or search of its own.
    sites: "",
  };
  let section = sessionStorage.getItem("myzilla-insight-section") ?? "map";
  if (!Object.hasOwn(sections, section)) section = "map";
  const offsets: Record<string, number> = {};
  let lastFrom = 0,
    lastTo = 0;
  const overview = document.getElementById("personal-overview")!,
    root = document.getElementById("personal-insights")!;
  const phone = matchMedia("(max-width: 960px)");
  let searchOpen = false;
  const searchLabel = () => !searchOpen ? "開啟洞察搜尋" : search ? "前往洞察搜尋欄" : "收合洞察搜尋";
  const loading = '<div class="review-skeleton" aria-hidden="true"></div>';
  function placeholders() {
    overview.innerHTML = `<div class="section-heading" aria-hidden="true"><strong>你的瀏覽線索</strong></div><div class="personal-cards list" aria-hidden="true">${`<article>${loading}</article>`.repeat(3)}</div>`;
    root.innerHTML = `<p role="status" class="sr-only">正在整理你的內容線索…</p><div class="insight-placeholder" aria-hidden="true"></div>${loading}`;
  }
  placeholders();
  function render() {
    const d = current;
    if (!d) return;
    const topic = d.highlights.topic;
    const change = d.highlights.change;
    const long = d.highlights.long;
    overview.innerHTML = `<div class="section-heading"><div><h2>你的瀏覽線索</h2></div><a href="#insights" data-view="insights">全部洞察 →</a></div><div class="personal-cards list">
  <article><small>持續關注</small><h3>${topic ? esc(topicName(topic)) : "還需要更多線索"}</h3><p>${topic ? `${topic.days} 個活躍日 · ${topic.pages} 個不同頁面 · ${topic.months} 個月` : "不同日期的相關頁面累積後，會在這裡出現。"}</p>${topic ? evidence(topic.id) : ""}</article>
  <article><small>相較前一期</small>${change ? changeCard(change, d.comparison) : `<h3>${d.comparison.comparable ? "關注的主題變化不大" : "還無法比較"}</h3><p>${d.comparison.comparable ? "兩期的主題占比變化都未達顯示門檻。" : "兩段期間都要有可分析的紀錄，才能看出變化。"}</p>`}</article>
  <article><small>${long?.dormant ? "值得找回" : "長期回訪"}</small>${long ? pageRow(long) : "<h3>跨月線索還在累積</h3>"}<p>${long ? `${long.months} 個月、${long.days} 天曾回來，最後一次${dayLabel(long.last)}。` : "在不同月份反覆查閱的內容會出現在這裡。"}</p></article></div>`;
    const topics = arrangeTopics(d.topics, d.intersections);
    const names = new Map(topics.map((t) => [t.id, t.name]));
    for (const t of d.changes) t.label = names.get(t.id) ?? t.label;
    for (const p of d.intersections) {
      const [a, b] = p.id.split(":");
      p.a = names.get(a) ?? p.a;
      p.b = names.get(b) ?? p.b;
    }
    const tiles = topics
      .map(
        (t: any) =>
          `<article class="topic-card${t.under ? " nested" : ""}"><details class="insight-evidence topic" data-evidence="${esc(t.id)}"><summary><span class="topic-text"><h3>${esc(t.name)}</h3><span class="topic-facts">${t.mode === "work" ? "工作需要 · " : ""}${t.under ? "多半是上面那個主題的頁面，" : ""}看過 ${t.days} 天，共 ${t.pages} 個頁面${dayLabel(t.last) === "今天" ? "" : `，最近一次${dayLabel(t.last)}`}</span></span></summary><div></div>
            <p class="note">出現在 ${t.months} 個月份、${t.sites} 個網站，${t.kind === "rule" ? "依網站" : "依標題用詞"}歸成同一個主題。</p>
            <details class="topic-adjust"><summary>調整這個主題</summary><form data-topic="${esc(t.id)}"><label>主題名稱<input name="label" maxlength="80" value="${esc(t.label)}"></label><label>這對我的意義<select name="mode"><option value="interest" ${t.mode === "interest" ? "selected" : ""}>關注的內容</option><option value="work" ${t.mode === "work" ? "selected" : ""}>只是工作需要</option><option value="exclude">分類不準／不重要，排除</option></select></label><button>儲存調整</button></form></details></details>${location.protocol.startsWith("http") ? topicLink(t.id, t.name, query) : ""}</article>`,
      )
      .join("");
    const pages = d.counts[sections[section]] ?? 0;
    const sites = section === "sites";
    root.innerHTML = `<div class="insight-tools"><nav class="insight-jumps" aria-label="洞察面向">${[
    ["map", "主題"],
    ["paths", "探索路徑"],
    ["long", "長期線索"],
    ["sites", "網站統計"],
  ]
    .map(
      ([id, label]) =>
        `<button type="button" data-jump="${id}" aria-pressed="${id === section || (id === "map" && ["changes", "pairs"].includes(section))}" aria-controls="insight-${id}">${label}</button>`,
    )
    .join("")}</nav>
    <button type="button" data-search-toggle aria-expanded="${searchOpen}" aria-controls="insight-search" aria-label="${searchLabel()}">${icon("search")}</button>
    <form id="insight-search" data-insight-search><label><span class="sr-only">搜尋主題或頁面</span><input name="search" type="search" maxlength="200" value="${esc(search)}" placeholder="搜尋主題或頁面"></label><button>搜尋洞察</button><button type="button" data-insight-clear ${search ? "" : 'class="close-search"'}>${search ? "清除搜尋" : "取消"}</button></form></div><p id="insight-message" role="status"></p>
  <section id="insight-map"><h2>反覆出現的主題 <small>${d.counts.topics} 個主題</small></h2><p class="topic-definition">至少跨兩天、兩個頁面的相關內容。點主題看是哪些頁面。</p><div class="topic-grid list">${tiles || empty("此期間尚無跨兩天、至少兩個頁面的主題線索。")}</div>${
    offset
      ? ""
      : `<div class="topic-notes"><section><h3>和前一期比</h3>${
          !d.comparison.comparable
            ? "<p>前後兩期都要有紀錄才能比較。</p>"
            : !d.changes.length
              ? "<p>沒有明顯變化。</p>"
              : d.changes.every(minor)
                ? `<p>差不多。差最多的是 ${esc(d.changes[0].label)}，從 ${share(d.changes[0].previous, d.comparison.previousUnits)} 到 ${share(d.changes[0].current, d.comparison.currentUnits)}。</p>`
                : `<ul>${d.changes.slice(0, 3).map((t: any) => `<li>${changeTitle(t)}，${share(t.previous, d.comparison.previousUnits)} → ${share(t.current, d.comparison.currentUnits)}</li>`).join("")}</ul>`
        }<button type="button" data-jump="changes">看期間與算法</button></section><section><h3>一起出現的主題</h3>${
          d.intersections.length
            ? `<ul>${d.intersections.slice(0, 3).map((p: any) => `<li>${esc(p.a)} 和 ${esc(p.b)}，共 ${p.pages} 頁</li>`).join("")}</ul>`
            : "<p>還沒有兩個主題重複出現在同一頁。</p>"
        }<button type="button" data-jump="pairs">看共同頁面</button></section></div>`
  }</section>
  <section id="insight-paths"><h2>我的探索路徑</h2><p>共 ${d.counts.paths} 段，依造訪時間排列。每段先列和主題有關的頁面，其他的收在下面。</p><div class="list">${d.paths.map((p: any) => `<article class="insight-block"><h3>${esc(p.topic)}</h3><p>${dayLabel(p.start)} ${clockTime(p.start)}–${dayLabel(p.end) === dayLabel(p.start) ? "" : dayLabel(p.end) + " "}${clockTime(p.end)} · ${p.total} 個不同頁面 · ${esc(p.source.browser)} · ${esc(p.source.profile)} · ${esc(p.source.device)}</p><ol class="page-rows">${(p.related ?? p.steps.slice(0, 5)).map((s: any) => `<li>${pageRow(s, "", `<time>${clockTime(s.at)}</time>`)}</li>`).join("")}</ol>${evidence(p.id, p.others ? `同一段時間還看了 ${p.others} 個頁面` : "查看全部頁面")}</article>`).join("") || empty("目前沒有符合條件的探索片段，可切換期間再試。")}</div></section>
  <section id="insight-changes"><button type="button" class="back" data-back="map">← 回到主題</button><h2>最近的我有什麼不同</h2><p>比較 ${date(d.comparison.from)} 至 ${date(d.comparison.to - 1)}，和前一期 ${date(d.comparison.previousFrom)} 至 ${date(d.comparison.previousTo - 1)}。</p><details class="comparison"><summary>哪些變化會列出？</summary>
    <p>${d.comparison.anchoredToLatest ? "以最後一筆紀錄為準，往前算 30 天。" : ""}同一頁每天只計一次。主題在兩期合計至少 3 筆，且占比相差至少 1 個百分點或只在其中一期出現，才會列出。</p></details>
    ${d.comparison.comparable ? `${d.changes.length && d.changes.every(minor) ? "<p>這一期和前一期差不多，只有小幅增減。</p>" : ""}<div class="list">${d.changes.map((t: any) => `<article class="fact-row"><div>${changeText(t, d.comparison)}</div>${method(t, d.comparison)}${evidence(t.id)}</article>`).join("") || empty("兩期的主題占比變化都未達顯示門檻。")}</div>` : empty("其中一期沒有內容紀錄，暫不判定升溫或淡出。")}</section>
  <section id="insight-pairs"><button type="button" class="back" data-back="map">← 回到主題</button><h2>我的興趣交集</h2><p>共 ${d.counts.intersections} 組主題，曾在至少兩個頁面一起出現，橫跨至少兩天。</p><div class="list">${d.intersections.map((p: any) => `<article class="fact-row"><div><h3>${esc(p.a)} × ${esc(p.b)}</h3><p>${p.pages} 個共同頁面，出現在 ${p.days} 天</p></div>${evidence(p.id)}</article>`).join("") || empty("目前沒有足夠的跨主題共同頁面。")}</div></section>
  <section id="insight-long"><h2>我的長期線索</h2><p>至少跨兩個月份、三天回訪的同一內容。至少 30 天未回訪會標為「值得找回」，以資料最後一筆為基準。共 ${d.counts.longterm} 頁。</p><div class="list">${d.longterm.map((p: any) => `<article class="insight-long">${pageRow(p, `${p.dormant ? '<b class="dormant">值得找回</b> · ' : ""}${p.months} 個月、${p.days} 天，最後一次${dayLabel(p.last)}`)}</article>`).join("") || empty("此期間尚無跨月反覆回訪的頁面，可切換「全部」查看長期紀錄。")}</div></section>
  ${pages > limit ? `<div class="insight-pages">${offset > 0 ? "<button data-insight-prev>上一頁洞察</button>" : ""}<p>${offset + 1}–${Math.min(offset + limit, pages)} / ${pages} 項</p>${pages > offset + limit ? "<button data-insight-next>下一頁洞察</button>" : ""}</div>` : ""}<div class="insight-notes" ${sites ? "hidden" : ""}><details><summary>我的主題調整（${d.feedback.length}）</summary>${d.feedback.map((f: any) => `<p>${esc(f.label || f.topic)} · ${f.mode === "exclude" ? "已排除" : f.mode === "work" ? "工作需要" : "自訂名稱"} <button data-reset-topic="${esc(f.topic)}">恢復自動判斷</button></p>`).join("") || "<p>尚無調整。</p>"}</details><details class="insight-method"><summary>分析依據與範圍</summary><p>從 ${d.pages.toLocaleString()} 個頁面整理。${d.selected.toLocaleString()} 筆造訪，${d.eligible.toLocaleString()} 筆參與分析；主題涵蓋 ${d.matchedPages.toLocaleString()} 個頁面。${d.utility.toLocaleString()} 筆工具／空白頁與 ${d.nonWeb.toLocaleString()} 筆非網頁紀錄未參與分析，歷史完整保留。依標題與網址判斷，可能分類不準，可逐項修正；同一頁每天只計一次，月份依 ${esc(d.zone)}。主題可重疊，統計不代表實際閱讀時間或人格。</p><p>探索路徑只串起同一裝置、瀏覽器和設定檔中，相隔不超過 30 分鐘的造訪。每段至少有 3 個不同頁面，其中至少 2 頁有共同主題。你可能同時開了多個分頁，未必是依序點開。<a href="/help.html#insights">如何解讀？</a></p></details></div>`;
    root.querySelector<HTMLElement>("[data-insight-search]")!.hidden = sites;
    const toggle = root.querySelector<HTMLElement>("[data-search-toggle]");
    if (toggle) toggle.hidden = sites;
    for (const id of Object.keys(sections)) {
      const el = document.getElementById("insight-" + id)!;
      el.hidden = id !== section;
    }
    for (const detail of document.querySelectorAll<HTMLDetailsElement>(
      "[data-evidence]:not(.topic)",
    )) {
      if (detail.closest("#insight-paths")) continue;
      const title = detail.closest("article")?.querySelector("h3")?.textContent;
      detail
        .querySelector("summary")
        ?.setAttribute("aria-label", `查看「${title ?? "此項目"}」的依據`);
    }
  }
  async function load(from: number, to: number) {
    lastFrom = from;
    lastTo = to;
    if (current && (current.from !== Math.max(0, from) || current.to !== to)) {
      offset = 0;
      for (const id of Object.keys(offsets)) delete offsets[id];
    }
    const v = ++version;
    query = new URLSearchParams({
      from: String(Math.max(0, from)),
      to: String(to),
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }).toString();
    root.setAttribute("aria-busy", "true");
    if (!current) placeholders();
    else {
      const status = document.getElementById("insight-message");
      if (status) status.textContent = "正在更新，目前仍顯示上次結果…";
    }
    try {
      const data = await api(
        `/api/insights?${query}&limit=${limit}&offset=${offset}&q=${encodeURIComponent(search)}`,
      );
      if (v !== version) return;
      const total = data.counts[sections[section]];
      if (offset > 0 && offset >= total) {
        offset = Math.max(0, Math.floor((total - 1) / limit) * limit);
        await load(from, to);
        return;
      }
      current = data;
      root.removeAttribute("aria-busy");
      render();
    } catch (e) {
      if (v === version) {
        root.removeAttribute("aria-busy");
        const message = errorMessage(e);
        announce(message, true);
        // The site numbers come from another request and may well be there.
        if (!current) document.getElementById("insight-sites")!.hidden = false;
        if (!current)
          overview.innerHTML = root.innerHTML =
            empty(esc(message)) +
            "<button data-insight-retry>重新載入洞察</button>";
        else {
          const status = document.getElementById("insight-message");
          if (status)
            status.innerHTML =
              esc(message) +
              " 目前仍顯示上次結果。 <button data-insight-retry>重試</button>";
        }
      }
    }
  }
  for (const container of [root, overview]) {
    container.addEventListener(
      "toggle",
      async (event) => {
        const detail = event.target as HTMLDetailsElement;
        if (!detail.open || !detail.dataset.evidence || detail.dataset.loaded)
          return;
        const target = detail.querySelector("div")!;
        const fetchPage = async (offset: number) => {
          const focused = target.contains(document.activeElement);
          const finish = pendingUI(target);
          if (!target.textContent) target.textContent = "正在讀取依據…";
          try {
            const r = await api(
              `/api/insights/evidence?${query}&topic=${encodeURIComponent(detail.dataset.evidence!)}&offset=${offset}`,
            );
            detail.dataset.loaded = "1";
            target.innerHTML = `<p>共 ${r.total} 頁${r.total > 20 ? `，第 ${offset + 1}–${Math.min(offset + 20, r.total)} 項` : ""}</p><ul class="page-rows">${r.items.map((p: any) => `<li>${pageRow(p, `${dayLabel(p.last)}看過${p.days ? `，共 ${p.days} 天` : ""}`)}</li>`).join("")}</ul>${offset > 0 ? "<button data-prev>上一頁</button>" : ""}${offset + 20 < r.total ? "<button data-next>下一頁</button>" : ""}`;
            if (focused) {
              target.tabIndex = -1;
              target.focus({ preventScroll: true });
            }
            target
              .querySelector("[data-prev]")
              ?.addEventListener("click", () => void fetchPage(offset - 20));
            target
              .querySelector("[data-next]")
              ?.addEventListener("click", () => void fetchPage(offset + 20));
          } catch (e) {
            target.innerHTML =
              esc(errorMessage(e)) +
              " <button data-evidence-retry>重試</button>";
            target
              .querySelector("[data-evidence-retry]")!
              .addEventListener("click", () => void fetchPage(offset));
          } finally {
            finish();
          }
        };
        await fetchPage(0);
      },
      true,
    );
  }
  function focusSearch() {
    const toggle = root.querySelector<HTMLButtonElement>("[data-search-toggle]");
    if (!toggle || !root.checkVisibility()) return;
    toggle.setAttribute("aria-expanded", String(searchOpen));
    toggle.setAttribute("aria-label", searchLabel());
    if (phone.matches && !searchOpen) toggle.focus();
    else root.querySelector<HTMLInputElement>("[data-insight-search] input")!.focus();
  }
  async function closeSearch() {
    if (search && !(await discardChanges(root))) return;
    const input = root.querySelector<HTMLInputElement>("[data-insight-search] input");
    if (input) input.value = "";
    searchOpen = false;
    focusSearch();
    if (!search) return;
    for (const id of Object.keys(offsets)) delete offsets[id];
    search = "";
    offset = 0;
    await load(current.from, current.to);
    focusSearch();
  }
  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !event.isComposing &&
        (event.target as Element).closest("[data-insight-search]")) {
      event.preventDefault();
      void closeSearch();
    }
  });
  root.addEventListener("input", (event) => {
    const input = event.target as HTMLInputElement;
    if (input.matches("[data-insight-search] input") && !input.value &&
        !(event as InputEvent).inputType && !(event as InputEvent).isComposing) void closeSearch();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "/" || event.defaultPrevented || event.altKey || event.metaKey ||
        event.ctrlKey || !phone.matches || !root.checkVisibility() ||
        (event.target as Element).closest("input, textarea, select, [contenteditable]") ||
        document.querySelector("dialog[open]")) return;
    event.preventDefault();
    searchOpen = true;
    focusSearch();
  });
  root.addEventListener("submit", async (event) => {
    const form = event.target as HTMLFormElement;
    if (form.hasAttribute("data-insight-search")) {
      event.preventDefault();
      if (!(await discardChanges(root))) return;
      for (const id of Object.keys(offsets)) delete offsets[id];
      search = String(new FormData(form).get("search") ?? "").trim();
      searchOpen = !!search;
      offset = 0;
      await load(current.from, current.to);
      focusSearch();
      return;
    }
    if (!form.dataset.topic) return;
    event.preventDefault();
    if (form.getAttribute("aria-busy") === "true") return;
    const data = new FormData(form);
    const finish = pendingUI(form);
    try {
      await api("/api/insights/feedback", "PUT", {
        topic: form.dataset.topic,
        label: data.get("label"),
        mode: data.get("mode"),
      });
      clearDirty(form);
      await load(current.from, current.to);
      focusHeading(document.getElementById("insight-map")!);
      announce("主題調整已儲存，可在「我的主題調整」恢復。");
    } catch (e) {
      const message = errorMessage(e);
      announce(message, true);
      document.getElementById("insight-message")!.textContent = message;
    } finally {
      finish();
    }
  });
  root.addEventListener("click", async (event) => {
    const b = (event.target as HTMLElement).closest<HTMLButtonElement>(
      "button",
    );
    if (!b) return;
    const jump = b.dataset.jump ?? b.dataset.back;
    if (jump) {
      if (!(await discardChanges(root))) return;
      offsets[section] = offset;
      section = jump;
      sessionStorage.setItem("myzilla-insight-section", section);
      offset = offsets[section] ?? 0;
      await load(current.from, current.to);
      focusHeading(document.getElementById("insight-" + section)!);
      return;
    }
    if (b.hasAttribute("data-insight-retry")) {
      await load(lastFrom, lastTo);
      if (root.checkVisibility()) focusHeading(root.querySelector("section:not([hidden])") ?? root);
      return;
    }
    if (b.hasAttribute("data-search-toggle")) {
      if (searchOpen && !search) await closeSearch();
      else {
        searchOpen = true;
        focusSearch();
      }
      return;
    }
    if (b.hasAttribute("data-insight-clear")) {
      await closeSearch();
      return;
    }
    try {
      if (
        b.hasAttribute("data-insight-next") ||
        b.hasAttribute("data-insight-prev")
      ) {
        if (!(await discardChanges(root))) return;
        offset = Math.max(
          0,
          offset + (b.hasAttribute("data-insight-next") ? limit : -limit),
        );
        await load(current.from, current.to);
        focusHeading(document.getElementById("insight-" + section)!);
      }
      if (b.dataset.resetTopic) {
        if (!(await discardChanges(root))) return;
        await api("/api/insights/feedback/" + b.dataset.resetTopic, "DELETE");
        await load(current.from, current.to);
        root.querySelector<HTMLElement>(".insight-notes summary")?.focus();
      }
    } catch (e) {
      document.getElementById("insight-message")!.textContent = (
        e as Error
      ).message;
    }
  });
  overview.addEventListener("click", (e) => {
    if ((e.target as HTMLElement).closest("[data-insight-retry]"))
      void load(lastFrom, lastTo).then(() => focusHeading(overview));
  });
  function show(id: string) {
    if (!Object.hasOwn(sections, id)) return;
    offsets[section] = offset;
    section = id;
    sessionStorage.setItem("myzilla-insight-section", section);
    offset = offsets[section] ?? 0;
    render();
  }
  return { load, show };
}
