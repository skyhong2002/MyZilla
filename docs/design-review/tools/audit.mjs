// Measure what screenshots cannot show: contrast, target size, narrow and
// enlarged layouts, and keyboard use. Prints one JSON report.
//   node audit.mjs http://127.0.0.1:PORT TOKENS_JSON
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
import { DIGEST, NOW, SIZES } from "./states.mjs";

const [base, tokensFile] = process.argv.slice(2);
const tokens = JSON.parse(readFileSync(tokensFile, "utf8"));
const pages = [
  ["/", null], ["/help.html", null], ["/community.html", null], ["/dashboard.html", null],
  [`/share/${tokens.interestShare}`, null], [`/collection/${tokens.collectionShare}`, null],
  ...["home", "bookmark", "article", "movie", "mood", "inbox", "collections", "search", "links", "online", "tools"].map((k) => ["/#" + k, "owner"]),
  [`/?collection=${tokens.trip}#collections`, "owner"],
  ...["overview", "history", "insights", "recap", "settings"].map((k) => ["/dashboard.html#" + k, "owner"]),
  ...["account", "interests", "friends", "shares"].map((k) => ["/community.html#" + k, "owner"]),
];
const browser = await chromium.launch();
async function open(path, account, options = {}) {
  const context = await browser.newContext({ reducedMotion: "reduce", locale: "zh-TW", timezoneId: "Asia/Taipei", ...options });
  if (account) await context.addInitScript((t) => sessionStorage.setItem("myzilla-token", t), tokens[account]);
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== base) return route.fulfill({ status: 204, body: "" });
    if (url.pathname === "/api/favicon") return route.fulfill({ json: { icon: null } });
    if (url.pathname === "/api/digest") return route.fulfill({ json: DIGEST });
    return route.continue();
  });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(NOW));
  await page.goto(base + path, { waitUntil: "networkidle" });
  return page;
}
// Text contrast against the nearest opaque background, by the WCAG formula.
const contrast = () => {
  const canvas = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
  const rgb = (color) => {
    canvas.clearRect(0, 0, 1, 1);
    canvas.fillStyle = color;
    canvas.fillRect(0, 0, 1, 1);
    return [...canvas.getImageData(0, 0, 1, 1).data];
  };
  const light = ([r, g, b]) => {
    const f = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const found = new Map();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let checked = 0;
  while (walker.nextNode()) {
    const el = walker.currentNode.parentElement;
    if (!walker.currentNode.textContent.trim() || !el.checkVisibility() || el.closest(":disabled, .sr-only, .skip-link, option, [data-favicon-host]")) continue;
    let node = el, back;
    while (node) {
      const c = rgb(getComputedStyle(node).backgroundColor);
      if (c[3] > 250) { back = c; break; }
      node = node.parentElement;
    }
    back ??= rgb(getComputedStyle(document.body).backgroundColor);
    const style = getComputedStyle(el), fore = rgb(style.color);
    const [a, b] = [light(fore), light(back)].sort((x, y) => y - x);
    const ratio = (a + 0.05) / (b + 0.05), px = parseFloat(style.fontSize);
    const need = px >= 24 || (px >= 18.66 && Number(style.fontWeight) >= 700) ? 3 : 4.5;
    checked++;
    if (ratio < need) found.set(`${el.tagName}.${el.className}`, `${ratio.toFixed(2)} ${walker.currentNode.textContent.trim().slice(0, 24)}`);
  }
  return { checked, low: [...found].map((x) => x.join(" ")) };
};
const small = () =>
  [...document.querySelectorAll("a,button,input,select,summary")]
    .filter((el) => el.checkVisibility() && !el.closest(".sr-only, p, li > small, td small, figcaption") && !el.matches(".sr-only, .skip-link, input[type=checkbox], input[type=radio], [type=file]"))
    .map((el) => [el, el.getBoundingClientRect()])
    .filter(([, r]) => r.width && r.bottom > 0 && (r.height < 24 || r.width < 24))
    .map(([el, r]) => `${el.tagName}.${el.className} "${(el.getAttribute("aria-label") ?? el.textContent).trim().slice(0, 18)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
const report = { contrast: {}, targets: {}, overflow: [], checkedText: 0, layouts: 0, keyboard: {} };
const queue = [...pages];
await Promise.all(Array.from({ length: 3 }, async () => {
  for (let entry = queue.shift(); entry; entry = queue.shift()) {
    const [path, account] = entry;
    for (const scheme of ["light", "dark"]) {
      const page = await open(path, account, { colorScheme: scheme, viewport: { width: 1440, height: 900 } });
      const result = await page.evaluate(contrast);
      report.checkedText += result.checked;
      if (result.low.length) report.contrast[`${path} ${scheme}`] = result.low;
      if (scheme === "light")
        for (const [width, zoom] of [[1440, 1], [1024, 1], [768, 1], [320, 1], [390, 2], [1440, 2]]) {
          await page.setViewportSize({ width, height: 900 });
          await page.evaluate((z) => (document.documentElement.style.fontSize = z === 1 ? "" : "200%"), zoom);
          await page.waitForTimeout(80);
          report.layouts++;
          const extra = await page.evaluate((w) => document.documentElement.scrollWidth - w, width);
          if (extra > 0) report.overflow.push(`${path} ${width}px ${zoom * 100}% +${extra}`);
        }
      await page.context().close();
    }
    const { width, height, isMobile, hasTouch } = SIZES.mobile;
    const phone = await open(path, account, { viewport: { width, height }, isMobile, hasTouch });
    const list = await phone.evaluate(small);
    if (list.length) report.targets[path] = [...new Set(list)].slice(0, 8);
    await phone.context().close();
  }
}));
// Keyboard: skip link, search shortcut, row menu, dialog focus and return, phone menu.
const active = (page) => page.evaluate(() => (document.activeElement.getAttribute("aria-label") ?? document.activeElement.textContent.trim().slice(0, 20)) || document.activeElement.id || document.activeElement.name);
const page = await open("/#bookmark", "owner", { viewport: { width: 1440, height: 900 } });
const k = report.keyboard;
await page.keyboard.press("Tab");
k.firstTab = await active(page);
k.focusRing = await page.evaluate(() => getComputedStyle(document.activeElement).outlineWidth);
await page.locator("body").evaluate(() => document.activeElement.blur());
await page.keyboard.press("/");
k.slash = await page.evaluate(() => document.activeElement.id);
const summary = page.locator(".item .more-menu summary").first();
await summary.focus();
await page.keyboard.press("Enter");
k.menuOpens = await page.locator(".more-menu[open]").count();
await page.keyboard.press("Escape");
k.menuEscapeReturns = await summary.evaluate((el) => el === document.activeElement && !el.parentElement.open);
const add = page.getByRole("button", { name: "新增網址", exact: true });
await add.focus();
await page.keyboard.press("Enter");
k.dialogFocus = await page.evaluate(() => document.activeElement.name);
await page.keyboard.press("Escape");
k.dialogReturns = await add.evaluate((el) => el === document.activeElement);
const phone = await open("/#home", "owner", { viewport: { width: 390, height: 844 } });
await phone.locator("[data-nav-toggle]").focus();
await phone.keyboard.press("Enter");
await phone.waitForTimeout(50);
k.sheetFocus = await active(phone);
k.sheetBackgroundInert = await phone.evaluate(() => document.querySelector("main").inert);
await phone.keyboard.press("Escape");
k.sheetReturns = await active(phone);
await browser.close();
console.log(JSON.stringify(report, null, 1));
