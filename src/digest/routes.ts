import type { Hono } from "hono";
import type { Registry } from "../accounts/registry";
import { DigestStore } from "./store";

// Digests are produced by src/digest/job.ts, never on request; the account can only
// read the latest one and turn the job off or on.
export function registerDigest(app: Hono, registry: Registry) {
  DigestStore.migrate(registry.db);
  app.get("/api/digest", (c) => {
    const store = new DigestStore(registry.db, c.get("account").id);
    const latest = store.latest();
    return c.json({
      enabled: store.enabled(),
      digest: latest
        ? {
            created: latest.created,
            from: latest.from,
            to: latest.to,
            ...latest.data,
          }
        : null,
    });
  });
  app.put("/api/digest", async (c) => {
    const account = c.get("account");
    if (account.id !== "owner" || account.credential === "device")
      return c.json({ error: "請使用擁有者帳號登入調整週回顧" }, 403);
    const input = await c.req.json().catch(() => null);
    if (typeof input?.enabled !== "boolean")
      return c.json({ error: "請選擇開啟或關閉" }, 400);
    new DigestStore(registry.db, account.id).setEnabled(input.enabled);
    return c.json({ enabled: input.enabled });
  });
}
