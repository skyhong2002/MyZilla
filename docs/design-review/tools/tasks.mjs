// The same real tasks on two builds, measured the same way.
//   node tasks.mjs TOKENS_JSON NAME=http://127.0.0.1:PORT [NAME=URL ...]
// For each task: clicks needed, how far down the answer is, and how many
// different pages the first screen shows. Prints one JSON table.
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
import { DIGEST, NOW, SIZES } from "./states.mjs";

const [tokensFile, ...targets] = process.argv.slice(2);
const { owner } = JSON.parse(readFileSync(tokensFile, "utf8"));
const browser = await chromium.launch();
const rows = [];
async function open(base, path, size, signedIn = true) {
  const { width, height, isMobile, hasTouch } = SIZES[size];
  const context = await browser.newContext({ viewport: { width, height }, isMobile: !!isMobile, hasTouch: !!hasTouch, reducedMotion: "reduce", locale: "zh-TW", timezoneId: "Asia/Taipei" });
  if (signedIn) await context.addInitScript((t) => sessionStorage.setItem("myzilla-token", t), owner);
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== base) return route.fulfill({ status: 204, body: "" });
    if (url.pathname === "/api/favicon") return route.fulfill({ json: { icon: null } });
    if (url.pathname === "/api/digest") return route.fulfill({ json: DIGEST });
    return route.continue();
  });
  const page = await context.newPage();
  // A control the old version lacks is reported as null, not waited for.
  page.setDefaultTimeout(4000);
  page.setDefaultNavigationTimeout(20000);
  await page.clock.setFixedTime(new Date(NOW));
  await page.goto(base + path, { waitUntil: "networkidle" });
  return page;
}
const top = (page, selector) =>
  page.locator(selector).filter({ visible: true }).first().evaluate((el) => Math.round(el.getBoundingClientRect().top + scrollY)).catch(() => null);
const firstScreen = (page, selector) =>
  page.locator(selector).evaluateAll((list) => {
    const seen = list.filter((el) => { const r = el.getBoundingClientRect(); return r.height && r.bottom <= innerHeight - (innerWidth < 960 ? 58 : 0); });
    return { rows: seen.length, different: new Set(seen.map((el) => el.href)).size };
  });
for (const target of targets) {
  const [name, base] = [target.slice(0, target.indexOf("=")), target.slice(target.indexOf("=") + 1)];
  for (const size of ["desktop", "mobile"]) {
    const add = (task, values) => rows.push({ version: name, size, task, ...values });
    // 1. Find the least recent of the pages about 口琴 again.
    for (const [label, extra] of [["預設", ""], ["每次造訪", "&group=visits"]]) {
      const page = await open(base, `/dashboard.html?q=%E5%8F%A3%E7%90%B4${extra}#history`, size);
      const links = "#history-list a:is(.visit, .recent-visit)";
      const found = await page.locator(links).evaluateAll((list) => {
        const firstAt = new Map();
        list.forEach((el, i) => firstAt.has(el.href) || firstAt.set(el.href, [i + 1, Math.round(el.getBoundingClientRect().bottom + scrollY)]));
        const last = [...firstAt.values()].at(-1);
        return { pages: firstAt.size, rowsToSeeAll: last?.[0], pxToSeeAll: last?.[1] };
      });
      add(`搜尋「口琴」找齊所有頁面（${label}）`, { ...found, ...(await firstScreen(page, links)) });
      await page.context().close();
    }
    // 2. Compare every topic, then open one topic's pages.
    let page = await open(base, "/dashboard.html#insights", size);
    const cards = await page.locator("#insight-map .topic-card").evaluateAll((list) => ({
      height: Math.round(list.reduce((n, el) => n + el.getBoundingClientRect().height, 0) / list.length),
      controls: list[1].querySelectorAll("summary, a").length,
      visibleControls: [...list[1].querySelectorAll("summary, a, button")].filter((el) => el.checkVisibility()).length,
    }));
    add("洞察：每個主題的高度與可見操作數", cards);
    // 3. Site statistics from the overview.
    await page.context().close();
    page = await open(base, "/dashboard.html#overview", size);
    await page.locator('#overview-view a[data-view="insights"]').first().click();
    let clicks = 1;
    await page.waitForTimeout(150);
    if (!(await page.locator("#sites-list tr").first().isVisible())) {
      await page.locator('summary:has-text("網站使用統計")').click();
      clicks++;
    }
    add("從總覽看到所有網站的表格", { clicks, px: await top(page, "#sites-list tr") });
    await page.context().close();
    // 5. Reach the first saved link, and the first page with its dwell time.
    page = await open(base, "/#bookmark", size);
    add("我的網址：第一筆的位置與第一屏筆數", { px: await top(page, ".item"), ...(await firstScreen(page, ".item h2 a")) });
    await page.context().close();
    page = await open(base, "/dashboard.html?range=30#recap", size);
    add("停留時間：第一個連結的位置", { px: await top(page, ".dwell-table tbody tr") });
    await page.context().close();
    // 4. Sign in from a dashboard link.
    page = await open(base, "/dashboard.html", size, false);
    clicks = 0;
    if (!(await page.locator('[name="handle"]').first().isVisible())) {
      await page.locator('a[href="/community.html"]').filter({ visible: true }).first().click();
      await page.waitForLoadState("networkidle");
      clicks++;
    }
    add("從瀏覽頁登入：看到帳號欄位前的點擊", { clicks, px: await top(page, '[name="handle"]') });
    await page.context().close();
  }
}
await browser.close();
console.log(JSON.stringify(rows, null, 1));
