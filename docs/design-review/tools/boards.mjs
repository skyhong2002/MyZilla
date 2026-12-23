// Lay screenshots out on boards: desktop left, phone right, one caption per state.
//   node boards.mjs SHOTS_DIR OUT_DIR            boards of one version, for review
//   node boards.mjs BEFORE_DIR OUT_DIR AFTER_DIR one before/after board per state
import { chromium } from "@playwright/test";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { STATES as WEB, EXTENSION_STATES } from "./states.mjs";

const STATES = [...WEB, ...EXTENSION_STATES];

const [shots, out, after] = process.argv.slice(2).map((p) => resolve(p));
mkdirSync(out, { recursive: true });
const size = (file) => {
  const head = readFileSync(file).subarray(16, 24);
  return { width: head.readUInt32BE(0), height: head.readUInt32BE(4) };
};
// Scaled to `width` and cut at `cap`, like a page seen from its top.
function picture(dir, id, device, width, cap) {
  const file = `${dir}/${id}_${device}.png`;
  if (!existsSync(file)) return { html: `<div style="width:${width}px"></div>`, height: 0 };
  const real = size(file),
    height = Math.min(cap, Math.round((real.height * width) / real.width));
  return {
    height,
    html: `<div class="shot" style="width:${width}px;height:${height}px"><img src="${pathToFileURL(file)}" width="${width}"></div>`,
  };
}
const CAPTION = 44;
const boards = [];
if (after) {
  for (const state of STATES) {
    const cells = [
      picture(shots, state.id, "desktop", 760, 1200),
      picture(after, state.id, "desktop", 760, 1200),
      picture(shots, state.id, "mobile", 300, 1200),
      picture(after, state.id, "mobile", 300, 1200),
    ];
    if (!cells.some((c) => c.height)) continue;
    boards.push({
      name: state.id,
      width: 2220,
      rows: [{ caption: `${state.id}　Before / After（桌機）　Before / After（手機）`, cells }],
    });
  }
} else {
  // Dialogs and notices share a board; full pages get one, or share when short.
  for (const view of [false, true]) {
    const [wide, narrow, cap, limit] = view ? [1000, 300, 660, 2050] : [1120, 390, 1720, 1900];
    let rows = [],
      used = 0;
    const flush = () => {
      if (rows.length)
        boards.push({
          name: `${String(boards.length + 1).padStart(2, "0")}-${rows[0].id}`,
          width: wide + narrow + 72,
          rows,
        });
      rows = [];
      used = 0;
    };
    for (const state of STATES.filter((s) => !!s.view === view)) {
      const cells = [
          picture(shots, state.id, "desktop", wide, cap),
          picture(shots, state.id, "mobile", narrow, cap),
        ],
        height = Math.max(...cells.map((c) => c.height));
      if (!height) continue;
      if (used + height + CAPTION > limit) flush();
      rows.push({ id: state.id, caption: state.id, cells });
      used += height + CAPTION;
    }
    flush();
  }
}
const browser = await chromium.launch({ args: ["--allow-file-access-from-files"] });
const page = await browser.newPage();
await page.goto(pathToFileURL(resolve(shots, "/")).href).catch(() => {});
for (const board of boards) {
  await page.setViewportSize({ width: board.width, height: 800 });
  await page.setContent(
    `<style>body{margin:0;padding:0 24px 24px;background:#8b8b93;font:600 20px "Noto Sans CJK TC",sans-serif;color:#fff}.row{display:flex;gap:24px;align-items:flex-start}p{margin:0;height:${CAPTION}px;line-height:${CAPTION}px}.shot{overflow:hidden;flex:none}img{display:block}</style>${board.rows.map((r) => `<p>${r.caption}</p><div class="row">${r.cells.map((c) => c.html).join("")}</div>`).join("")}`,
    { waitUntil: "load" },
  );
  await page.screenshot({
    path: `${out}/${board.name}.${after ? "jpg" : "png"}`,
    fullPage: true,
    ...(after ? { type: "jpeg", quality: 82 } : {}),
  });
}
await browser.close();
console.log(boards.length, "boards");
