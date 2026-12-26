// Photograph every state in states.mjs and record what each page did.
//   node capture.mjs http://127.0.0.1:PORT TOKENS_JSON OUT_DIR SIZE [id,id,...]
// One browser, a few tabs at a time; retries a state once on a slow host.
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { SIZES, STATES, NOW, DIGEST, IMPORT_FILE } from "./states.mjs";

const [base, tokensFile, out, sizeName, filter] = process.argv.slice(2);
const tokens = JSON.parse(readFileSync(tokensFile, "utf8"));
const size = SIZES[sizeName];
const ids = filter?.split(",");
const tabs = Number(process.env.TABS ?? 3);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const records = [];

async function photograph(state) {
  const account = state.account ?? "owner";
  const context = await browser.newContext({
    viewport: { width: size.width, height: size.height },
    deviceScaleFactor: size.deviceScaleFactor,
    isMobile: !!size.isMobile,
    hasTouch: !!size.hasTouch,
    timezoneId: "Asia/Taipei",
    locale: "zh-TW",
    reducedMotion: "reduce",
    colorScheme: state.theme === "dark" ? "dark" : "light",
  });
  const record = { id: state.id, size: sizeName, external: [], errors: [], failedSteps: [] };
  let pending = 0,
    quietSince = Date.now(),
    expired = false,
    secret = false;
  const deleted = new Set();
  const settle = async (limit = 9000) => {
    const start = Date.now();
    while (Date.now() - start < limit) {
      if (!pending && Date.now() - quietSince > 300) return;
      await new Promise((r) => setTimeout(r, 50));
    }
  };
  try {
    if (account !== "none")
      await context.addInitScript((t) => sessionStorage.setItem("myzilla-token", t), tokens[account]);
    // Nothing leaves the machine: favicons, the AI digest and outside links are local fixtures.
    await context.route("**/*", (route) => {
      const request = route.request(),
        url = new URL(request.url()),
        write = request.method() !== "GET";
      if (url.origin !== base) {
        record.external.push(url.origin);
        return route.fulfill({ status: 204, body: "" });
      }
      const api = /^\/(api|auth)\//.test(url.pathname);
      if (api && state.api === "loading") return;
      if (api && state.api === "error")
        return route.fulfill({ status: 500, contentType: "application/json", body: "{}" });
      if (api && expired) return route.fulfill({ status: 401, json: { error: "請登入或檢查存取金鑰" } });
      if (url.pathname === "/api/favicon") return route.fulfill({ json: { icon: null } });
      if (url.pathname === "/auth/google/config") return route.fulfill({ json: { enabled: true } });
      if (url.pathname === "/api/digest")
        return route.fulfill({ json: account === "owner" ? { ...DIGEST, enabled: !state.digestOff } : { digest: null } });
      if (state.fake && write) {
        if (state.fake === "hang") return;
        if (request.method() === "DELETE") deleted.add(url.pathname.split("/").pop());
        if (url.pathname.endsWith("/link")) return route.fulfill({ json: { path: "/s/example-short-link" } });
        if (url.pathname.endsWith("/device-token") && (secret = true))
          return route.fulfill({ json: { token: "example-sync-key-not-a-real-credential-0000" } });
        return route.fulfill({ json: { ok: true } });
      }
      if (secret && url.pathname === "/api/community/me")
        return route.fetch().then(async (response) =>
          route.fulfill({ json: { ...(await response.json()), deviceKey: true } }));
      // Later reads agree with a delete that was only pretended.
      if (deleted.size && url.pathname === "/api/portal/items")
        return route.fetch().then(async (response) => {
          const body = await response.json();
          const items = body.items.filter((item) => !deleted.has(item.id));
          return route.fulfill({ json: { ...body, items, total: body.total - deleted.size } });
        });
      return route.continue();
    });
    const page = await context.newPage();
    page.on("pageerror", (e) => record.errors.push(e.message));
    page.on("request", () => pending++);
    const done = () => {
      pending = Math.max(0, pending - 1);
      quietSince = Date.now();
    };
    page.on("requestfinished", done);
    page.on("requestfailed", done);
    await page.clock.setFixedTime(new Date(NOW));
    const path = state.path.replace(/\{(\w+)\}/g, (_, name) => tokens[name]);
    const response = await page.goto(base + path, { waitUntil: "load", timeout: 30000 });
    record.status = response.status();
    if (state.api === "loading") await page.waitForTimeout(900);
    else await settle();
    for (const step of state.steps ?? []) {
      try {
        if (step.wait) await page.waitForTimeout(step.wait);
        else if (step.expire) expired = true;
        else if (step.file)
          await page.locator('input[type="file"]').first().setInputFiles({
            name: "myzilla-collections.json",
            mimeType: "application/json",
            buffer: Buffer.from(JSON.stringify(IMPORT_FILE)),
          });
        else if (step.fill) await page.locator(step.fill[0]).first().fill(step.fill[1], { timeout: 5000 });
        else {
          let target;
          for (const selector of step.click) {
            const found = page.locator(selector).filter({ visible: true }).first();
            if (await found.count()) {
              target = found;
              break;
            }
          }
          if (!target && step.optional) continue;
          await (target ?? page.locator(step.click[0]).first()).click({ timeout: 5000 });
        }
      } catch (error) {
        record.failedSteps.push(JSON.stringify(step) + " " + error.message.split("\n")[0]);
      }
      if (state.fake !== "hang") await settle(4000);
    }
    await page.waitForTimeout(state.steps ? 650 : 100);
    if (!state.view) {
      const full = await page.evaluate(() => document.documentElement.scrollHeight);
      await page.setViewportSize({
        width: size.width,
        height: Math.max(size.height, Math.min(full, size.maxHeight)),
      });
      await page.waitForTimeout(200);
    }
    if (state.scrollTo) await page.locator(state.scrollTo).first().scrollIntoViewIfNeeded();
    else if (!state.view) await page.evaluate(() => scrollTo(0, 0));
    Object.assign(
      record,
      await page.evaluate((width) => ({
        // A phone widens its layout to fit wide content, so compare with the device.
        overflow: document.documentElement.scrollWidth - width,
        pageHeight: document.documentElement.scrollHeight,
        h1: [...document.querySelectorAll("h1")].map((e) => e.textContent.trim()),
      }), size.width),
    );
    await page.screenshot({ path: `${out}/${state.id}_${sizeName}.png` });
    return record;
  } finally {
    await context.close();
  }
}
const queue = STATES.filter((s) => (!ids || ids.includes(s.id)) && (!s.only || s.only === sizeName));
await Promise.all(
  Array.from({ length: tabs }, async () => {
    for (let state = queue.shift(); state; state = queue.shift()) {
      let record;
      for (let attempt = 1; attempt <= 2 && !record; attempt++)
        record = await photograph(state).catch((error) => {
          console.error(state.id, sizeName, "attempt", attempt, error.message.split("\n")[0]);
        });
      records.push(record ?? { id: state.id, size: sizeName, failed: true });
    }
  }),
);
await browser.close();
records.sort((a, b) => a.id.localeCompare(b.id));
writeFileSync(`${out}/record-${sizeName}${ids ? "-partial" : ""}.json`, JSON.stringify(records, null, 1));
const bad = records.filter((r) => r.failed || r.overflow > 0 || r.errors?.length || r.failedSteps?.length);
console.log(`${sizeName}: ${records.length} states, ${bad.length} to check`);
for (const r of bad) console.log(JSON.stringify({ ...r, h1: undefined, external: undefined }));
if (records.some((r) => r.failed)) process.exitCode = 1;
