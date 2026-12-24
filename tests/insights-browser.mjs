import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const temp = await mkdtemp(join(tmpdir(), "myzilla-insights-"));
const token = "insights-browser-fixture-token-".repeat(2),
  base = "http://127.0.0.1:18147";
const server = spawn(
  process.execPath,
  ["--import", "tsx", "src/server/index.ts"],
  {
    env: {
      ...process.env,
      PORT: "18147",
      MYZILLA_DB: join(temp, "test.sqlite"),
      MYZILLA_TOKEN: token,
    },
    stdio: "pipe",
  },
);
let browser;
try {
  for (let n = 0; n < 100; n++) {
    try {
      if ((await fetch(base + "/health")).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  const events = [];
  let index = 0;
  for (const date of ["2025-12-01", "2025-12-02", "2026-01-05", "2026-02-10"])
    for (let n = 0; n < 25; n++)
      events.push({
        kind: "visit",
        id: String(index++),
        url: `https://example.test/cloud/${n}`,
        title:
          n === 0
            ? "<img src=x onerror=alert(1)> OAuth Cloudflare"
            : `OAuth Cloudflare ${n}`,
        visitedAt: Date.parse(date) + n * 60000,
        transition: "link",
      });
  for (let n = 0; n < 3; n++)
    events.push({
      kind: "visit",
      id: String(index++),
      url: `https://database.test/${n}`,
      title: "SQLite database",
      visitedAt: Date.parse("2026-02-10") + n * 60000,
      transition: "link",
    });
  const r = await fetch(base + "/api/events", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      deviceId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      source: {
        browser: "Brave",
        profile: "Default",
        device: "Fixture",
        method: "native",
      },
      events,
    }),
  });
  assert.equal(r.status, 200);
  browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base + "/dashboard.html");
  await page.locator("#key-choice summary").click();
  await page.locator("#token").fill(token);
  await page.getByRole("button", { name: "解鎖回顧", exact: true }).click();
  await page.locator("#personal-overview h2").waitFor();
  await page.locator('.app-nav [data-view="recap"]').click();
  await page.locator("#dwell-threshold").waitFor();
  assert.notEqual(
    await page.locator("#estimated-stat").innerText(),
    "無可估算區間",
  );
  await page.locator("#dwell-threshold").selectOption("60");
  await page.waitForFunction(
    () =>
      document.querySelector("#estimated-stat")?.textContent === "無可估算區間",
  );
  await page.locator("#dwell-threshold").selectOption("180");
  await page.waitForFunction(
    () =>
      document.querySelector("#estimated-stat")?.textContent !== "無可估算區間",
  );
  await page.locator("#dwell-search input").fill("Cloudflare");
  await page.getByRole("button", { name: "搜尋連結", exact: true }).click();
  await page.locator("#dwell-panel tbody tr").first().waitFor();
  assert.ok(
    (await page.locator("#dwell-panel tbody").innerText()).includes(
      "Cloudflare",
    ),
  );
  await page.setViewportSize({ width: 390, height: 850 });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.locator('.app-nav [data-view="overview"]').click();
  assert.equal(await page.locator("#time-stat").innerText(), "尚未記錄");
  await page.getByRole("link", { name: "全部洞察 →", exact: true }).click();
  await page.locator('[data-jump="sites"]').click();
  await page.locator("#sites-list tr").first().waitFor();
  assert.equal(
    await page.locator("#personal-insights > section:visible").count(),
    0,
  );
  // Changes and shared pages open from the topics page.
  for (const id of ["map", "changes", "map", "pairs", "map", "paths", "long", "map"]) {
    await page.locator(`[data-jump="${id}"]`).click();
    await page.waitForFunction(
      (id) => document.querySelector(`#insight-${id}`)?.hidden === false,
      id,
    );
    assert.equal(
      await page.locator("#personal-insights > section:visible").count(),
      1,
    );
  }
  await page.locator('[data-jump="long"]').click();
  await page.getByRole("button", { name: "下一頁洞察", exact: true }).click();
  await page.getByText("13–24 / 25 項", { exact: true }).waitFor();
  await page.locator('[data-jump="map"]').click();
  await page.locator("#insight-map .topic-card").first().waitFor();
  await page.locator('[data-jump="long"]').click();
  await page.getByText("13–24 / 25 項", { exact: true }).waitFor();
  await page.locator('[data-jump="map"]').click();
  const card = page.locator(".topic-card").filter({
    has: page.getByRole("heading", { name: "身分驗證與 OAuth", exact: true }),
  });
  // The topic itself opens onto its pages.
  await card.locator("summary").first().click();
  await card.locator(".insight-evidence ul").waitFor();
  assert.equal(await card.locator(".insight-evidence li").count(), 20);
  await card.getByRole("button", { name: "下一頁", exact: true }).click();
  await page.waitForFunction(
    () =>
      document.querySelector("#insight-map .topic-card .insight-evidence") !==
      null,
  );
  await card
    .locator(".insight-evidence")
    .getByText(/第 21–25 項/)
    .waitFor();
  assert.equal(await page.locator("#personal-insights img").count(), 0);
  await card.getByText("調整這個主題", { exact: true }).click();
  await card.locator('input[name="label"]').fill("我的身分驗證專案");
  await card.locator('select[name="mode"]').selectOption("work");
  await card.getByRole("button", { name: "儲存調整", exact: true }).click();
  await page
    .locator("#insight-map")
    .getByRole("heading", { name: "我的身分驗證專案", exact: true })
    .waitFor();
  const changed = page.locator(".topic-card").filter({
    has: page.getByRole("heading", { name: "我的身分驗證專案", exact: true }),
  });
  await changed.locator("summary").first().click();
  await changed.getByText("調整這個主題", { exact: true }).click();
  await changed.locator("select").selectOption("exclude");
  await changed.getByRole("button", { name: "儲存調整", exact: true }).click();
  await page.waitForFunction(
    () =>
      !document
        .querySelector("#insight-map")
        ?.textContent.includes("我的身分驗證專案"),
  );
  await page
    .locator("summary")
    .filter({ hasText: /我的主題調整/ })
    .click();
  await page.getByRole("button", { name: "恢復自動判斷", exact: true }).click();
  await page
    .locator("#insight-map")
    .getByRole("heading", { name: "身分驗證與 OAuth", exact: true })
    .waitFor();
  await page.locator("#insight-map").scrollIntoViewIfNeeded();
  await page.screenshot({ path: "data/insights-desktop.png", fullPage: false });
  await page.setViewportSize({ width: 390, height: 850 });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  await page.screenshot({ path: "data/insights-mobile.png", fullPage: false });
  await page.locator("#range-select").selectOption("7");
  await page.locator('[data-jump="changes"]').click();
  await page
    .getByText("其中一期沒有內容紀錄，暫不判定升溫或淡出。", { exact: true })
    .waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS: all five insights, overview, evidence pagination, title escaping, topic rename/work/exclusion/reset, empty period and mobile layout",
  );
} finally {
  await browser?.close();
  server.kill("SIGTERM");
  await new Promise((r) => server.once("exit", r));
  await rm(temp, { recursive: true, force: true });
}
