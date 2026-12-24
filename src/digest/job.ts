// Scheduled by deploy/myzilla-digest.timer. Owner only: other accounts have not agreed to send history to an external model.
// Usage: npm run digest [-- --force] [-- --days 7]
import { DatabaseSync } from "node:sqlite";
import { BrowsingRepository } from "../browsing/repository";
import { DigestStore } from "./store";
import { askWhile, DigestTurnedOff, runDigest } from "./pipeline";
import { gatewayAsk } from "./gateway";

// The central AI gateway is required (docs/ai-digest.md); fail before touching the database when it is not configured.
const env = process.env;
for (const name of ["MYZILLA_LLM_BASE_URL", "MYZILLA_LLM_API_KEY"])
  if (!env[name]) {
    console.error(
      `[digest] ${name} is not set; configure the AI gateway in .env (docs/ai-digest.md)`,
    );
    process.exit(1);
  }

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const db = new DatabaseSync(process.env.MYZILLA_DB ?? "./data/myzilla.sqlite");
db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;");
DigestStore.migrate(db);
const store = new DigestStore(db, "owner");
const repo = new BrowsingRepository(db, "events");
const log = (line: string) =>
  console.log(`[digest ${new Date().toISOString()}] ${line}`);
if (!store.enabled()) {
  log("skipped: turned off by the account in 匯入與設定");
  db.close();
  process.exit(0);
}

const models = await gatewayAsk(
  env.MYZILLA_LLM_BASE_URL!,
  env.MYZILLA_LLM_API_KEY!,
  log,
);
try {
  const result = await runDigest(
    store,
    {
      rows: () => repo.insightRows(),
      revision: () => repo.insightRevision(),
    },
    askWhile(() => store.enabled(), models.ask),
    {
      classifier: env.MYZILLA_CLASSIFIER_MODEL || undefined,
      interpreter: env.MYZILLA_INTERPRETER_MODEL || undefined,
      days: Number(arg("--days") ?? 7),
      force: process.argv.includes("--force"),
    },
  );
  log(
    result.status === "skipped"
      ? `skipped: ${result.reason}`
      : `${result.status}; model calls: ${result.calls.join(", ") || "none"}`,
  );
} catch (error) {
  if (!(error instanceof DigestTurnedOff)) throw error;
  log("stopped: turned off by the account in 匯入與設定");
} finally {
  await models.close();
  db.close();
}
