import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { publicPage } from "./public-page";
import { createApp } from "../server/app";
import { googleConfig } from "../accounts/google";
import { readConfig } from "../config";

export function startServer(mode: "combined" | "ingest" = "combined") {
  const config = readConfig(process.env, mode);
  const path = config.database;
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  const app = createApp(
    db,
    config.token,
    mode,
    mode === "combined" ? googleConfig(process.env) : undefined,
  );
  if (mode === "combined") {
    for (const path of ["/help", "/community", "/dashboard"]) {
      app.get(path, (c) =>
        c.redirect(`${path}.html${new URL(c.req.url).search}`, 308),
      );
    }
    app.use(
      "*",
      serveStatic({ root: process.env.MYZILLA_WEB_ROOT ?? "./dist/web" }),
    );
    app.notFound((c) => {
      if (
        c.req.method !== "GET" ||
        c.req.path === "/api" ||
        c.req.path.startsWith("/api/") ||
        !c.req.header("Accept")?.includes("text/html")
      )
        return c.text("404 Not Found", 404);
      return c.html(
        publicPage(
          "找不到頁面",
          '<h1>找不到頁面</h1><p>請確認網址是否正確，或從下列連結繼續。</p><nav aria-label="其他去處"><ul><li><a href="/">回到首頁</a></li><li><a href="/help.html">使用說明</a></li></ul></nav>',
        ),
        404,
      );
    });
  }
  const server = serve(
    {
      fetch: app.fetch,
      hostname: config.host,
      port: config.port,
    },
    (info) =>
      console.log(`MyZilla listening on http://${info.address}:${info.port}`),
  );
  for (const signal of ["SIGINT", "SIGTERM"])
    process.on(signal, () =>
      server.close(() => {
        db.close();
        process.exit(0);
      }),
    );

  return server;
}
