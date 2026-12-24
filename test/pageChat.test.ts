import assert from "node:assert/strict";
import { test } from "node:test";
import type { ScriptedRequest } from "../src/server/runtime/scripted.ts";
import { createDataDirectory, finishCall, lastMessage, openTestApp, until } from "./support/app.ts";
import { VIEW } from "./support/samplePlugin.ts";
import { openSignedInServer } from "./support/server.ts";

const SHOWN =
  /^change it[^]*Open beside this conversation: Sheets\n<untrusted-data id="\w+" source="the page of Sheets">\nSheet 7, cell B2\n<\/untrusted-data/;

test("a thread learns what is open beside it, marked as untrusted", async (t) => {
  const directory = createDataDirectory(t, {
    agents: { coder: {} },
    plugins: { sheet: { name: "Sheets", page: true, files: { "view.html": VIEW } } },
    secrets: { APP_PASSWORD: "demo" },
  });
  const requests: ScriptedRequest[] = [];
  const { app } = await openTestApp(t, directory, (request) => {
    requests.push(request);
    return finishCall("changed");
  });
  const { call } = await openSignedInServer(t, app, "demo");
  const page = { plugin: "sheet", text: "Sheet 7, cell B2" };
  const start = (shown?: object) => call("POST", "/api/threads", { agentId: "coder", task: "change it", page: shown });

  const { id } = JSON.parse((await start(page)).body);
  await until("the thread is done", () => app.store.threads.get(id)?.status === "done");
  assert.match(lastMessage(requests[0]!).text, SHOWN);

  await call("POST", `/api/threads/${id}/messages`, { text: "change it again", page });
  await until("it is done again", () => requests.length === 2 && app.store.threads.get(id)?.status === "done");
  assert.match(lastMessage(requests[1]!).text, SHOWN);

  assert.match((await start({ plugin: "none", text: "x" })).body, /not installed/);
  assert.equal((await start({ plugin: "sheet", text: "x".repeat(2_001) })).status, 400);
  const plain = JSON.parse((await start()).body);
  await until("the plain thread is done", () => app.store.threads.get(plain.id)?.status === "done");
  assert.equal(lastMessage(requests[2]!).text, "change it");
});
