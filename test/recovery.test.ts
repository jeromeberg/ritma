import assert from "node:assert/strict";
import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { sendMessage } from "../src/server/threads/control.ts";
import { answerApproval } from "../src/server/permissions/answer.ts";
import { openStore } from "../src/server/store/index.ts";
import { createDataDirectory, openTestApp, until } from "./support/app.ts";
import { startMcpServer } from "./support/mcpServer.ts";
import { SEND_TOOL, sendOnceScript } from "./support/scripts.ts";

async function startWorker(directory: string): Promise<ChildProcess> {
  const worker = fileURLToPath(new URL("./support/worker.ts", import.meta.url));
  const started = spawn(process.execPath, [worker, directory], { stdio: ["ignore", "pipe", "inherit"] });
  await once(started.stdout, "data");
  return started;
}

async function killWorker(worker: ChildProcess) {
  const exited = new Promise((resolve) => worker.once("exit", resolve));
  worker.kill("SIGKILL");
  await exited;
}

const mailer = (url: string, permission: string) => ({
  agents: { mailer: { connectors: ["mail"], permissions: { [SEND_TOOL]: permission } } },
  connectors: { mail: { server: { type: "http", url } } },
});

test("an outside call cut off by a crash is not repeated; you are asked", async (t) => {
  const mail = await startMcpServer(t, () => new Promise(() => undefined));
  const directory = createDataDirectory(t, mailer(mail.url, "allow"));
  const worker = await startWorker(directory);
  await until("the message is being sent", () => mail.sent.length === 1);
  await killWorker(worker);

  const { app } = await openTestApp(t, directory, sendOnceScript);
  const { id } = app.store.threads.byOrigin("worker")!;
  const needsYou = await until("it asks", () => app.store.threads.get(id)?.needsYou);
  assert.equal(needsYou.kind, "uncertain");
  assert.match(needsYou.detail, /mcp__mail__send .*hello/);
  assert.equal(mail.sent.length, 1);

  await sendMessage(app, id, "It was sent. Go on.");
  await until("it is done", () => app.store.threads.get(id)?.status === "done");
  assert.equal(mail.sent.length, 1);
});

test("a pending approval survives a crash and then runs once", async (t) => {
  const mail = await startMcpServer(t, async () => "sent");
  const directory = createDataDirectory(t, mailer(mail.url, "ask"));
  const worker = await startWorker(directory);
  await until("the approval is stored", () => {
    const store = openStore(`${directory}/state/ritma.sqlite`);
    const pending = store.approvals.pending().length;
    store.close();
    return pending === 1;
  });
  await killWorker(worker);

  const { app } = await openTestApp(t, directory, sendOnceScript);
  const pending = await until("the approval is shown", () => app.store.approvals.pending()[0]);
  assert.equal(mail.sent.length, 0);
  await answerApproval(app, pending.id, true);
  await until("it is done", () => app.store.threads.byOrigin("worker")?.status === "done");
  assert.deepEqual(mail.sent, ["hello"]);
});
