import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { SCRIPTED_MODEL } from "../src/server/runtime/scripted.ts";
import { sendMessage } from "../src/server/threads/control.ts";
import { createThread } from "../src/server/threads/create.ts";
import { chatOf, createDataDirectory, isWorkThread, openTestApp, until, writeFiles } from "./support/app.ts";
import { docker, quietly } from "./support/docker.ts";
import { openSignedInServer } from "./support/server.ts";
import { runAs } from "./support/shell.ts";

const names = (...list: string[]) => docker(...list, "--format", "{{.Name}}").split("\n");

test("deleting an agent ends its work and removes everything it has, but nothing of another agent", async (t) => {
  const directory = createDataDirectory(t, {
    agents: {
      ritma: {},
      coder: { tools: ["shell", "files"], permissions: { shell: "ask" }, memory: "Old notes" },
      other: { tools: ["shell"] },
    },
    secrets: { APP_PASSWORD: "demo" },
  });
  const signIn = { url: "https://example.com", client: { client_id: "x" }, tokens: { access_token: "x" } };
  writeFiles(directory, {
    "state/mcp-sign-ins.json": JSON.stringify({ "coder/notes": signIn, "other/notes": signIn, "you/notes": signIn }),
  });
  const { app, close } = await openTestApp(t, directory, (request) =>
    isWorkThread(request) || request.system.includes("Old notes")
      ? { calls: [{ name: "shell", arguments: { command: "ls" } }] }
      : { text: "ok" },
  );
  const { instance } = app.containers;
  const nameOf = (agentId: string) => `ritma-${instance}-${agentId}`;
  t.after(async () => {
    await close();
    quietly(() => docker("volume", "rm", "--force", nameOf("coder"), `${nameOf("coder")}_browser`, nameOf("other")));
  });
  const { call } = await openSignedInServer(t, app, "demo");

  for (const agentId of ["coder", "other"]) await runAs(app, agentId, "echo kept > /workspace/chat/note.txt");
  docker("volume", "create", `${nameOf("coder")}_browser`);
  const request = { agentId: "coder", title: "", model: null, createdByThread: null };
  const work = createThread(app, { ...request, task: "List the files" });
  const later = createThread(app, { ...request, task: "Later", when: { kind: "at", time: Date.now() + 3_600_000 } });
  await sendMessage(app, chatOf(app, "coder").id, "List the files");
  await until("both runs wait for an approval", () => app.store.approvals.pending().length === 2);

  assert.equal((await call("DELETE", "/api/agents/ritma")).status, 409);
  assert.ok(app.config.agents.has("ritma"));
  const deleted = await call("DELETE", "/api/agents/coder");
  assert.equal(deleted.status, 200, deleted.body);
  assert.deepEqual(app.errors(), []);

  assert.deepEqual([...app.config.agents.keys()].sort(), ["other", "ritma"]);
  assert.equal(existsSync(join(directory, "agents/coder")), false);
  assert.equal((await app.config.history("coder"))[0]?.message, "Delete coder");
  assert.deepEqual(app.store.approvals.pending(), []);
  for (const { id } of [work, later])
    assert.deepEqual([app.store.threads.get(id)?.status, app.store.threads.get(id)?.outcome], ["done", "cancelled"]);
  assert.equal((await app.runtime.status(chatOf(app, "coder").conversationId!)).busy, false);
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(join(directory, "state/mcp-sign-ins.json"), "utf8"))), [
    "other/notes",
    "you/notes",
  ]);

  const mine = (name: string) => name.startsWith(nameOf(""));
  assert.deepEqual(names("volume", "ls").filter(mine), [nameOf("other")]);
  assert.equal(docker("ps", "--all", "--quiet", "--filter", `name=${nameOf("coder")}`), "");
  assert.match((await runAs(app, "other", "cat /workspace/chat/note.txt")).stdout, /kept/);

  assert.equal((await call("DELETE", "/api/agents/coder")).status, 409);
  assert.equal((await call("POST", "/api/agents", { name: "Coder", model: SCRIPTED_MODEL })).status, 409);
});
