import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { stringify } from "yaml";
import { openApp } from "../src/server/app.ts";
import { createThread } from "../src/server/threads/create.ts";
import { GLOBAL_FILE, SECRETS_FILE } from "../src/shared/configFiles.ts";
import { APP_NAME } from "../src/shared/app.ts";

const TIME_LIMIT_MS = 120_000;
const TASK = "Call finish_thread now, with the word ready as the result. Do nothing else.";

async function trySmokeThread(directory: string) {
  const app = await openApp({ dataDirectory: directory });
  try {
    if (app.config.problems.length > 0)
      throw new Error(app.config.problems.map(({ path, message }) => `${path}: ${message}`).join("\n"));
    const { id } = createThread(app, {
      agentId: "smoke",
      title: "Smoke test",
      task: TASK,
      model: null,
      createdByThread: null,
    });
    const deadline = Date.now() + TIME_LIMIT_MS;
    while (Date.now() < deadline) {
      const thread = app.store.threads.get(id);
      if (thread?.needsYou) throw new Error(thread.needsYou.detail);
      if (thread?.status === "done") return { report: thread.report, cost: app.store.usage.ofThread(id) };
      await sleep(200);
    }
    throw new Error("The model did not finish in time");
  } finally {
    await app.close();
  }
}

const model = process.argv[2];
if (!model) throw new Error("Usage: npm run smoke -- <provider>/<model>");
const source = process.env.DATA_DIR ?? join(homedir(), `.${APP_NAME}`);
const directory = mkdtempSync(join(tmpdir(), `${APP_NAME}-smoke-`));
try {
  mkdirSync(join(directory, "agents", "smoke"), { recursive: true });
  for (const name of [GLOBAL_FILE, SECRETS_FILE]) copyFileSync(join(source, name), join(directory, name));
  writeFileSync(
    join(directory, "agents", "smoke", "agent.yaml"),
    stringify({ name: "Smoke", model, tools: [], budget: { turns_per_run: 3, cost_per_thread: 0.1 } }),
  );
  console.log(await trySmokeThread(directory));
} finally {
  rmSync(directory, { recursive: true, force: true });
}
