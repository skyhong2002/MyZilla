import { pageLabel } from "../shared/page-label";
import { rowActions } from "./curation";
import { shortUrl } from "./format";
import { favicon } from "./favicons";
import { escapeText as esc } from "./ux";

// The address of a page: with its path on wide screens, only the site on phones,
// where the path would be cut to a few useless letters.
export function address(url: string) {
  const full = shortUrl(url);
  return `<span class="address-full">${esc(full)}</span><span class="address-site">${esc(full.split("/")[0])}</span>`;
}
// One visited page as a compact row: site icon, title, one line of facts and
// the two things to do with it. The extension has no collections to add to.
export function pageRow(
  p: { url: string; title: string },
  facts = "",
  before = "",
) {
  const label = pageLabel(p);
  const details = [facts, esc(label.detail), address(p.url)].filter(Boolean);
  return `<div class="page-row">${before}${favicon(p.url)}<div class="page-row-body"><a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer" data-favicon-checked="true">${esc(label.title)}</a><small title="${esc(p.url)}">${details.join(" · ")}</small></div>${location.protocol.startsWith("http") ? rowActions({ url: p.url, title: p.title || p.url }) : ""}</div>`;
}
// The first steps for an account without any data yet.
export function startGuide(settings = "/dashboard.html#settings") {
  const step = (title: string, text: string, link: string) =>
    `<li><h3>${title}</h3><p>${text}</p>${link}</li>`;
  return `<section class="start-guide"><h2>從這三步開始</h2><p>這裡目前是空的，只有你看得到。完成第一步，就會開始出現內容。</p><ol>${step("同步瀏覽紀錄", "安裝擴充功能，或匯入各瀏覽器的既有歷史。", `<a class="button primary" href="${settings}">設定同步</a>`)}${step("放上常用網站", "每天會開的網址會排在「今天」最上面。", '<a class="button" href="/#bookmark">新增常用網址</a>')}${step("整理第一份選集", "把同一個主題的連結放在一起，寫下為什麼值得看。", '<a class="button" href="/#collections">前往主題選集</a>')}</ol></section>`;
}
