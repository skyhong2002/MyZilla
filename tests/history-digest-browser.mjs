// History times and the AI digest notices, with synthetic visits and a stored,
// made-up digest. No model is called.
import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
const port = process.env.TEST_PORT ?? "18151";
const temp = await mkdtemp(join(tmpdir(), "myzilla-history-"));
const token = "history-browser-fixture-token-".repeat(2),
  base = `http://127.0.0.1:${port}`,
  file = join(temp, "test.sqlite");
const server = spawn(process.execPath, ["--import", "tsx", "src/server/index.ts"], {
  env: { ...process.env, PORT: port, HOST: "127.0.0.1", MYZILLA_DB: file, MYZILLA_TOKEN: token },
  stdio: "pipe",
});
const headers = { authorization: `Bearer ${token}`, "content-type": "application/json" };
const failures = [];
async function check(name, work) {
  try {
    await work();
  } catch (error) {
    failures.push(`${name}: ${error.message.split("\n").slice(0, 6).join(" ")}`);
  }
}
let browser;
try {
  for (let n = 0; n < 100; n++) {
    try {
      if ((await fetch(base + "/health")).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  const now = Date.now(),
    HOUR = 3600000,
    DAY = 24 * HOUR;
  const events = [];
  const visit = (url, title, visitedAt) =>
    events.push({ kind: "visit", id: String(events.length), url, title, visitedAt, transition: "link" });
  // One address whose title changed and changed back, plus an old visit.
  visit("https://titles.test/page", "甲譜練習", now - 5 * HOUR);
  visit("https://titles.test/page", "乙譜練習", now - 4 * HOUR);
  visit("https://titles.test/page", "甲譜練習", now - 3 * HOUR);
  visit("https://titles.test/page", "甲譜練習", now - 60 * DAY);
  for (let n = 0; n < 501; n++) visit("https://many.test/", "大量造訪", now - 2 * DAY - n * 60000);
  for (let n = 0; n < 20; n++) visit("https://retry.test/", "重試測試", now - 6 * HOUR - n * 60000);
  for (let n = 0; n < 56; n++) visit(`https://dwell.test/${n}`, "停留測試", now - HOUR + n * 10000);
  for (let n = 0; n < events.length; n += 200) {
    const sent = await fetch(base + "/api/events", {
      method: "POST",
      headers,
      body: JSON.stringify({
        deviceId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        source: { browser: "Brave", profile: "Default", device: "Fixture", method: "native" },
        events: events.slice(n, n + 200),
      }),
    });
    assert.equal(sent.status, 200);
  }
  const db = new DatabaseSync(file);
  db.exec("PRAGMA busy_timeout=5000");
  const from = Date.parse("2026-11-05T00:00:00+08:00"),
    to = Date.parse("2026-11-12T00:00:00+08:00");
  db.prepare(
    "INSERT INTO ai_digests(account,created,period_from,period_to,revision,input_hash,model,data) VALUES('owner',?,?,?,'fixture','fixture','fixture',?)",
  ).run(
    Date.parse("2026-11-12T08:00:00+08:00"),
    from,
    to,
    JSON.stringify({ headline: "虛構的一週重點", observations: [], threads: [], question: "", refs: {}, stats: { visits: 12 } }),
  );
  db.close();

  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1280, height: 1000 }, timezoneId: "Asia/Taipei", locale: "zh-TW" });
  await context.addInitScript((t) => sessionStorage.setItem("myzilla-token", t), token);
  const page = await context.newPage(),
    errors = [];
  page.setDefaultTimeout(5000);
  page.on("pageerror", (e) => errors.push(e.message));
  const search = async (words, range = "0") => {
    await page.goto(`${base}/dashboard.html?range=${range}&q=${encodeURIComponent(words)}#history`);
    // Going to the same address keeps the page, and whatever was opened on it.
    await page.reload();
    await page.locator(".page-entry").first().waitFor();
  };
  const toggle = page.locator("button.times-toggle"),
    rows = page.locator(".visit-times li");

  await check("grouped rows and individual times identify the device", async () => {
    await search("乙譜");
    assert.match(await page.locator(".page-entry").innerText(), /Brave · Default · Fixture/);
    await search("甲譜");
    await toggle.click();
    assert.match(await rows.first().innerText(), /Brave · Default · Fixture/);
  });
  await check("rapid clicks cannot skip the last page of dwell results", async () => {
    await page.goto(base + "/dashboard.html#recap");
    const next = page.locator("[data-dwell-next]");
    await next.waitFor();
    await next.evaluate((button) => { button.click(); button.click(); });
    await page.locator("[data-dwell-status]").waitFor({ state: "detached" });
    assert.equal(await page.locator("[data-dwell-prev]:enabled").count(), 1);
    assert.equal(await next.isDisabled(), true);
  });

  await check("opened times match the search", async () => {
    await search("甲譜");
    assert.equal(await toggle.innerText(), "3 次");
    await toggle.click();
    await rows.first().waitFor();
    assert.equal(await rows.count(), 3);
  });
  await check("opened times match the period", async () => {
    await search("甲譜", "7");
    assert.equal(await toggle.innerText(), "2 次");
    await toggle.click();
    await rows.first().waitFor();
    assert.equal(await rows.count(), 2);
  });
  await check("without a search every title counts", async () => {
    await search("titles.test");
    assert.equal(await toggle.innerText(), "4 次");
    await toggle.click();
    await rows.first().waitFor();
    assert.equal(await rows.count(), 4);
  });
  await check("a page with more than 500 visits names the limit", async () => {
    await search("大量造訪");
    await toggle.click();
    const all = page.locator("[data-all-times]");
    assert.equal(await all.innerText(), "列出最近 500 次");
    await page.getByText("共 501 次", { exact: false }).last().waitFor();
    await all.click();
    await page.getByText("只列出最近 500 次，共 501 次。").waitFor();
    assert.equal(await rows.count(), 500);
  });
  let fail = "";
  await page.route("**/api/visits?**", (route) => {
    const url = new URL(route.request().url());
    return fail && url.searchParams.has("url") && url.searchParams.get("limit") === fail
      ? route.fulfill({ status: 500, contentType: "application/json", body: "{}" })
      : route.continue();
  });
  await check("the first load can be retried", async () => {
    await search("重試測試");
    fail = "12";
    await toggle.click();
    await page.locator(".visit-times [role=alert]").waitFor();
    fail = "";
    await page.locator(".visit-times").getByRole("button", { name: "重試" }).click();
    await page.waitForFunction(() => document.querySelectorAll(".visit-times li").length === 12);
  });
  await check("listing every visit can be retried after it fails", async () => {
    await search("重試測試");
    await toggle.click();
    assert.equal(await page.locator("[data-all-times]").innerText(), "列出全部 20 次");
    fail = "500";
    await page.locator("[data-all-times]").click();
    await page.locator(".visit-times [role=alert]").waitFor();
    fail = "";
    // Closing and opening again is the obvious way out, so it has to work too.
    await toggle.click();
    if (!(await rows.first().isVisible())) await toggle.click();
    await rows.first().waitFor();
    fail = "500";
    await page.locator("[data-all-times]").click();
    await page.locator(".visit-times [role=alert]").waitFor();
    assert.equal(await rows.count(), 12);
    fail = "";
    await page.locator("[data-all-times]").click();
    await page.waitForFunction(() => document.querySelectorAll(".visit-times li").length === 20);
    assert.equal(await page.locator(".visit-times [role=alert]").count(), 0);
  });

  await check("reopening a loading group reuses its pending request", async () => {
    await search("重試測試");
    const calls = await page.evaluate(() => {
      const original = window.fetch;
      let count = 0;
      window.fetch = (...args) => {
        if (String(args[0]).includes("url=")) count++;
        return original(...args);
      };
      const button = document.querySelector("button.times-toggle");
      button.click();
      button.click();
      button.click();
      window.fetch = original;
      return count;
    });
    assert.equal(calls, 1);
    await page.locator("[data-all-times]").click();
    await page.waitForFunction(() => document.querySelectorAll(".visit-times li").length === 20);
  });

  const home = page.locator(".home-digest");
  const readHome = async (width) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base + "/#home");
    await page.reload();
    await home.waitFor();
    return home.innerText();
  };
  for (const width of [1280, 390]) {
    await check(`home names the period and the AI source at ${width}`, async () => {
      const text = await readHome(width);
      assert.match(text, /本週回顧/);
      assert.match(text, /11\/5–11\/11/);
      assert.match(text, /11\/12/);
      assert.match(text, /外部 AI/);
    });
  }
  await check("settings say what is sent", async () => {
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto(base + "/dashboard.html#settings");
    const card = page.locator("#digest-settings");
    await card.getByRole("checkbox", { name: "允許產生 AI 週回顧" }).waitFor();
    const text = await card.innerText();
    for (const part of ["標題", "網址", "瀏覽時段", "主題統計", "更早", "最後一次造訪"]) assert.ok(text.includes(part), part);
  });
  await page.setViewportSize({ width: 1280, height: 1000 });
  // Turning off the digest must work even when browsing statistics fail.
  await page.route("**/api/report?**", (route) => route.fulfill({ status: 500, json: {} }));
  await page.reload();
  await page.locator("#message button").waitFor();
  await page.getByRole("checkbox", { name: "允許產生 AI 週回顧" }).uncheck();
  await page.locator("#digest-status").getByText("已關閉，不會再送出資料。").waitFor();
  await page.unroute("**/api/report?**");
  for (const width of [1280, 390]) {
    await check(`home shows the kept digest as switched off at ${width}`, async () => {
      const text = await readHome(width);
      assert.doesNotMatch(text, /本週回顧/);
      assert.match(text, /最後一份回顧/);
      assert.match(text, /已關閉/);
      assert.match(text, /虛構的一週重點/);
      assert.match(text, /11\/5–11\/11/);
      assert.match(text, /外部 AI/);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    });
    await check(`the overview shows the kept digest as switched off at ${width}`, async () => {
      await page.goto(base + "/dashboard.html#overview");
      const digest = page.locator("#ai-digest");
      await digest.getByRole("heading", { name: "最後一份回顧" }).waitFor();
      assert.match(await digest.innerText(), /AI 週回顧已關閉/);
      if (width === 390) assert.match(await page.locator("#digest-link").innerText(), /最後一份回顧/);
    });
  }
  await check("the digest is kept and stays off", async () => {
    const state = await (await fetch(base + "/api/digest", { headers })).json();
    assert.equal(state.enabled, false);
    assert.equal(state.digest.headline, "虛構的一週重點");
  });
  assert.deepEqual(errors, []);
  assert.deepEqual(failures, []);
  console.log("PASS: opened visit times follow the search and period, name their limit and can be retried; the AI digest names its source, period and off state on wide and narrow screens");
} finally {
  await browser?.close();
  server.kill("SIGTERM");
  await new Promise((r) => server.once("exit", r));
  await rm(temp, { recursive: true, force: true });
}
