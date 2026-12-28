import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { cancelThread, continueThread, sendMessage, stopChat } from "../src/server/threads/control.ts";
import { createThread } from "../src/server/threads/create.ts";
import {
  chatOf,
  createDataDirectory,
  finishCall,
  isWorkThread,
  lastMessage,
  openTestApp,
  textsOf,
  toolResults,
  until,
} from "./support/app.ts";
import type { Script } from "../src/server/runtime/scripted.ts";

const request = (task: string) => ({ agentId: "coder", title: "", task, model: null, createdByThread: null });

test("an agent chats while its thread works, takes a steer, and gets the report", async (t) => {
  const gate = Promise.withResolvers<void>();
  let steered = false;
  const script: Script = async (r) => {
    if (isWorkThread(r)) {
      steered ||= r.messages.some((message) => message.text.includes("use tabs"));
      if (steered) return finishCall("done with tabs");
      if (toolResults(r).length === 0) await gate.promise;
      return { calls: [{ name: "web_fetch", arguments: { url: "http://127.0.0.1/" } }] };
    }
    const last = lastMessage(r);
    if (last.text === "build it")
      return { calls: [{ name: "start_thread", arguments: { title: "Build", task: "build the thing" } }] };
    return { text: last.text.startsWith("Report from the thread") ? "I read the report." : `You said: ${last.text}` };
  };
  const { app } = await openTestApp(t, createDataDirectory(t, { agents: { coder: { tools: ["web_fetch"] } } }), script);
  const chat = chatOf(app, "coder");
  await sendMessage(app, chat.id, "build it");
  const thread = await until("the thread runs", () =>
    app.store.threads.ofAgent("coder").find((each) => each.status === "doing"),
  );
  await sendMessage(app, chat.id, "how are you?");
  await until("the chat answers", async () => (await textsOf(app, chat.id)).includes("You said: how are you?"));
  assert.equal(app.store.threads.get(thread.id)?.status, "doing");

  await sendMessage(app, thread.id, "use tabs");
  gate.resolve();
  const done = await until("the thread is done", () =>
    app.store.threads.ofAgent("coder").find((each) => each.status === "done"),
  );
  assert.equal(done.outcome, "succeeded");
  assert.equal(done.report?.result, "done with tabs");
  await until("the report is read", async () => (await textsOf(app, chat.id)).includes("I read the report."));
});

test("a closed server loses nothing and finishes the thread after it reopens", async (t) => {
  const directory = createDataDirectory(t, { agents: { coder: {} } });
  const { app: first, close } = await openTestApp(
    t,
    directory,
    (r) => (isWorkThread(r) ? { text: "word ".repeat(400) } : { text: "hi" }),
    { tokensPerSecond: 50 },
  );
  const chat = chatOf(first, "coder");
  await sendMessage(first, chat.id, "remember me");
  const thread = createThread(first, request("long work"));
  await until(
    "both run",
    async () =>
      first.store.threads.get(thread.id)?.status === "doing" && (await textsOf(first, chat.id)).includes("hi"),
  );
  await close();

  const { app: second } = await openTestApp(t, directory, () => finishCall("after the restart"));
  const done = await until("the thread is done", () =>
    second.store.threads.ofAgent("coder").find((each) => each.status === "done"),
  );
  assert.equal(done.report?.result, "after the restart");
  assert.deepEqual((await textsOf(second, chat.id)).filter((text) => text === "remember me").length, 1);
});

test("a thread that answers in plain text waits for you, then goes on", async (t) => {
  const script: Script = (r) =>
    lastMessage(r).text === "blue" ? finishCall("painted blue") : { text: "Which colour?" };
  const at = Date.now();
  const { app } = await openTestApp(t, createDataDirectory(t, { agents: { coder: {} } }), script, { now: () => at });
  const { id } = createThread(app, request("paint"));
  const waiting = await until("it asks", () => app.store.threads.get(id)?.needsYou);
  await assert.rejects(stopChat(app, id), /Only a main chat can be stopped/);
  assert.deepEqual(waiting, { kind: "question", detail: "Which colour?", at });
  await sendMessage(app, id, "blue");
  await until("it is done", () => app.store.threads.get(id)?.status === "done");
  await assert.rejects(continueThread(app, id), /nothing to continue/);
  assert.equal(app.store.threads.get(id)?.status, "done");
});

test("cancelling ends a running thread, and the running limit holds the others back", async (t) => {
  let running = 0;
  const script: Script = async (_request, signal) => {
    running++;
    await once(signal, "abort");
    return {};
  };
  const directory = createDataDirectory(t, { agents: { coder: {} }, config: { limits: { running_threads: 1 } } });
  const { app } = await openTestApp(t, directory, script);
  const first = createThread(app, request("first"));
  const second = createThread(app, request("second"));
  await until("the first one runs", () => running === 1);
  assert.equal(app.store.threads.get(second.id)?.status, "todo");
  await cancelThread(app, first.id);
  assert.equal(app.store.threads.get(first.id)?.outcome, "cancelled");
  await until("the second one runs", () => running === 2);
  await cancelThread(app, second.id);
});

test("a model error in a thread asks for you", async (t) => {
  const { app } = await openTestApp(t, createDataDirectory(t, { agents: { coder: {} } }), () => ({
    error: "400 invalid request",
  }));
  const { id } = createThread(app, request("fail"));
  const needsYou = await until("it reports the error", () => app.store.threads.get(id)?.needsYou);
  assert.equal(needsYou.kind, "error");
  assert.match(needsYou.detail, /invalid request/);
});
