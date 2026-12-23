// Photograph the real browser extension in an isolated Chromium profile.
//   node capture-extension.mjs http://127.0.0.1:PORT TOKENS_JSON EXTENSION_DIR OUT_DIR
import { chromium } from "@playwright/test";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SIZES } from "./states.mjs";

const [base, tokensFile, source, out] = process.argv.slice(2);
const { owner } = JSON.parse(readFileSync(tokensFile, "utf8"));
const work = mkdtempSync(join(tmpdir(), "extension-"));
const dir = join(work, "extension");
cpSync(source, dir, { recursive: true });
const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
// The connection permission prompt cannot be answered headlessly.
manifest.host_permissions = ["http://127.0.0.1/*"];
writeFileSync(join(dir, "manifest.json"), JSON.stringify(manifest));
mkdirSync(out, { recursive: true });
const context = await chromium.launchPersistentContext(join(work, "profile"), {
  channel: "chromium",
  headless: true,
  locale: "zh-TW",
  timezoneId: "Asia/Taipei",
  reducedMotion: "reduce",
  args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`],
});
const [worker] = context.serviceWorkers().length
  ? context.serviceWorkers()
  : [await context.waitForEvent("serviceworker")];
const page = await context.newPage();
const errors = [],
  overflow = {};
page.on("pageerror", (e) => errors.push(e.message));
async function shoot(id) {
  for (const [name, size] of Object.entries(SIZES)) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.waitForTimeout(250);
    const full = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.setViewportSize({
      width: size.width,
      height: Math.max(size.height, Math.min(full, size.maxHeight)),
    });
    await page.waitForTimeout(250);
    await page.evaluate(() => scrollTo(0, 0));
    overflow[`${id}_${name}`] = await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    );
    await page.screenshot({ path: `${out}/${id}_${name}.png` });
  }
}
await page.goto(`chrome-extension://${new URL(worker.url()).host}/index.html`);
await page.waitForFunction(() =>
  document.querySelector("#capture-status")?.textContent?.includes("已暫停"),
);
await shoot("extension-setup");
for (const [id, value] of [
  ["server", base],
  ["token", owner],
  ["browser-name", "Chrome"],
  ["profile-name", "工作"],
  ["device-name", "Lin MacBook Air"],
])
  await page.locator("#" + id).fill(value);
await page.locator('#connect-form button[type="submit"]').click();
await page.waitForFunction(
  () => document.querySelector("#connection-state")?.textContent === "已連線",
);
await page.getByRole("button", { name: "開始記錄", exact: true }).click();
await page.waitForFunction(() =>
  document.querySelector("#capture-status")?.textContent?.includes("記錄中"),
);
await page.waitForTimeout(800);
await shoot("extension-recording");
const reading = await context.newPage();
await reading.goto(base + "/help.html");
await page.bringToFront();
await page.getByRole("button", { name: "挑選開啟的分頁" }).click();
await page.locator("[data-tab-pick]").first().waitFor();
await shoot("extension-tabs");
await context.close();
console.log(JSON.stringify({ errors, overflow }));
