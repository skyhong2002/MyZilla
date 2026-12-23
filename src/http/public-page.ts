import { xml } from "../portal/model";

export function snapshotDate(timestamp: number) {
  return new Date(timestamp).toLocaleDateString("zh-TW", {
    timeZone: "Asia/Taipei",
    dateStyle: "long",
  });
}

// The body is trusted markup. Escape snapshot fields at the insertion site.
export function publicPage(title: string, body: string) {
  return `<!doctype html>
<html lang="zh-Hant-TW"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow,noarchive">
<title>${xml(title)} · MyZilla</title>
<style>
:root{color-scheme:light dark;--bg:#f7f6f3;--paper:#fff;--text:#1c1b22;--muted:#55535e;--rule:#e3e1db;--accent:#3f41bf}
@media(prefers-color-scheme:dark){:root{--bg:#131318;--paper:#1b1b22;--text:#ecebf2;--muted:#b7b5c3;--rule:#2e2e39;--accent:#a9abff}}
body{background:var(--bg);color:var(--text);font:1rem/1.75 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang TC","Noto Sans TC","Noto Sans CJK TC","Microsoft JhengHei",system-ui,sans-serif;overflow-wrap:anywhere;margin:0 auto;padding:0 clamp(16px,5vw,40px) 4rem;max-width:44rem}
header{border-bottom:1px solid var(--rule);padding:1rem 0;margin-bottom:2rem;font-weight:700;font-size:1.125rem}
a{color:var(--accent);text-underline-offset:.2em}
header a{color:inherit;text-decoration:none}
a:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
h1,h2{margin:0 0 .5rem;line-height:1.4}
h1{font-size:clamp(1.5rem,5vw,2rem)}
h2{font-size:1.125rem;margin-bottom:0}
p{margin:.5rem 0;white-space:pre-wrap;text-wrap-style:pretty}
small,footer{display:block;font-size:.9rem;color:var(--muted)}
ul{list-style:none;margin:1.5rem 0;padding:0;border:1px solid var(--rule);border-radius:14px;background:var(--paper)}
li{padding:1rem clamp(12px,4vw,24px)}
li+li{border-top:1px solid var(--rule)}
li p{margin-bottom:0}
.category{display:flex;justify-content:space-between;gap:.5rem;flex-wrap:wrap;font-variant-numeric:tabular-nums}
header a{display:inline-flex;align-items:center;gap:.6rem}
main>small{margin-bottom:1rem}
.bar{height:8px;margin-top:.5rem;border-radius:9px;background:var(--rule);overflow:hidden}
.bar i{display:block;height:100%;border-radius:9px;background:var(--accent)}
.rest .bar i{background:var(--muted)}
.tags{margin:.5rem 0}
.tags span{display:inline-block;margin:0 .4rem .4rem 0;padding:.05rem .7rem;border:1px solid var(--rule);border-radius:99px;font-size:.875rem}
ol{list-style:none;counter-reset:n;margin:1.5rem 0;padding:0;border:1px solid var(--rule);border-radius:14px;background:var(--paper)}
ol li{position:relative;padding-left:clamp(44px,9vw,60px);counter-increment:n}
ol li::before{content:counter(n);position:absolute;left:clamp(14px,4vw,24px);color:var(--muted);font-weight:600}
</style></head><body><header><a href="/"><img src="/myzilla-mark.svg" width="30" height="23" alt="">MyZilla</a></header><main>${body}</main></body></html>`;
}

export function unavailable(reason: string) {
  return publicPage(
    "無法開啟分享",
    `<h1>無法開啟分享</h1><p>${xml(reason)}</p><p>請確認連結是否完整，或請分享者重新提供連結。</p><p><a href="/">前往 MyZilla 首頁</a></p>`,
  );
}
