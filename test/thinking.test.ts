import assert from "node:assert/strict";
import { test } from "node:test";
import { describeState, describeThread } from "../src/server/http/state.ts";
import type { ScriptedRequest } from "../src/server/runtime/scripted.ts";
import { sendMessage } from "../src/server/threads/control.ts";
import { chatOf, createDataDirectory, openTestApp, until } from "./support/app.ts";
import { openSignedInServer } from "./support/server.ts";

const LEVELS = ["off", "minimal", "low", "medium", "high"];

test("each chat keeps its own thinking level, which starts with the agent's", async (t) => {
  const directory = createDataDirectory(t, {
    agents: { ritma: { thinking: "low" }, coder: { thinking: "low" } },
    secrets: { APP_PASSWORD: "demo" },
  });
  const requests: ScriptedRequest[] = [];
  const script = (request: ScriptedRequest) => {
    requests.push(request);
    return { text: "ok" };
  };
  const { app, close } = await openTestApp(t, directory, script);
  const { call } = await openSignedInServer(t, app, "demo");
  const { id } = chatOf(app, "ritma");
  const usedAfterSending = async (threadId: string) => {
    const before = requests.length;
    await sendMessage(app, threadId, "hello");
    await until("the model answers", async () => {
      const { conversationId } = app.store.threads.get(threadId)!;
      return requests.length > before && !(await app.runtime.status(conversationId!)).busy;
    });
    return requests.at(-1)!.thinking;
  };

  assert.deepEqual(describeThread(app, id).thinking, { level: "low", levels: LEVELS });
  assert.equal(await usedAfterSending(id), "low");

  const changed = await call("POST", `/api/threads/${id}/thinking`, { level: "high" });
  assert.equal(changed.status, 200, changed.body);
  assert.equal(describeThread(app, id).thinking.level, "high");
  assert.equal(await usedAfterSending(id), "high");
  assert.equal(await usedAfterSending(chatOf(app, "coder").id), "low");
  assert.equal((await call("POST", `/api/threads/${id}/thinking`, { level: "huge" })).status, 400);

  await call("PATCH", "/api/agents/ritma/settings", { thinking: "off" });
  assert.equal(describeThread(app, id).thinking.level, "high");
  await call("PATCH", "/api/agents/coder/settings", { thinking: "off" });
  assert.equal(await usedAfterSending(chatOf(app, "coder").id), "off");

  await close();
  const reopened = await openTestApp(t, directory, script);
  assert.equal(describeThread(reopened.app, id).thinking.level, "high");
});

test("a quick chat starts with the chosen thinking level", async (t) => {
  const directory = createDataDirectory(t, { agents: { ritma: {} }, secrets: { APP_PASSWORD: "demo" } });
  const levels: string[] = [];
  const { app } = await openTestApp(t, directory, ({ thinking }) => {
    levels.push(thinking);
    return { text: "ok" };
  });
  const { call } = await openSignedInServer(t, app, "demo");
  assert.deepEqual(describeState(app).quickChatThinking, { level: "medium", levels: LEVELS });
  await call("POST", "/api/quick-chats", { text: "hello" });
  await until("the first answer", () => levels.length === 1);
  const { body } = await call("POST", "/api/quick-chats", { text: "hello", thinking: "minimal" });
  await until("the second answer", () => levels.length === 2);
  assert.deepEqual(levels, ["medium", "minimal"]);
  assert.equal(describeThread(app, JSON.parse(body).id).thinking.level, "minimal");
});
