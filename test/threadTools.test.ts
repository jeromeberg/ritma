import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import type { App } from "../src/server/app.ts";
import type { Script } from "../src/server/runtime/scripted.ts";
import { sendMessage } from "../src/server/threads/control.ts";
import { createThread } from "../src/server/threads/create.ts";
import {
  chatOf,
  createDataDirectory,
  finishCall,
  isWorkThread,
  lastMessage,
  openTestApp,
  textsOf,
  until,
} from "./support/app.ts";

const script: Script = (r) => {
  const { role, text } = lastMessage(r);
  if (isWorkThread(r)) return text === "ask" ? { text: "Which colour?" } : finishCall(`heard: ${text}`);
  if (role === "toolResult") return { text: `result: ${text}` };
  return text.startsWith("{") ? { calls: [JSON.parse(text)] } : { text: "ok" };
};

async function openChats(t: TestContext) {
  const { app } = await openTestApp(t, createDataDirectory(t, { agents: { ritma: {}, coder: {}, other: {} } }), script);
  const use = async (agentId: string, name: string, args: object = {}) => {
    const chat = chatOf(app, agentId);
    const results = async () => (await textsOf(app, chat.id)).filter((text) => text.startsWith("result: "));
    const before = (await results()).length;
    await sendMessage(app, chat.id, JSON.stringify({ name, arguments: args }));
    return until("the tool answers", async () => (await results())[before]);
  };
  return { app, use };
}

function addThread(app: App, agentId: string, options: { task?: string; tonight?: boolean; by?: string } = {}) {
  const when = options.tonight ? { kind: "at" as const, time: Date.now() + 3_600_000 } : { kind: "now" as const };
  return createThread(app, {
    agentId,
    title: `${agentId} work`,
    task: options.task ?? "work",
    model: null,
    createdByThread: options.by ?? null,
    when,
  }).id;
}

test("an agent moves and cancels its own threads by the ids it lists", async (t) => {
  const { app, use } = await openChats(t);
  const id = addThread(app, "coder", { tonight: true });
  assert.ok((await use("coder", "list_threads")).includes(id));
  assert.match(
    await use("coder", "change_thread", { thread: id, action: "reschedule", when: "2099-01-31T09:00" }),
    /Moved/,
  );
  assert.equal(new Date(app.store.threads.get(id)!.notBefore!).getUTCFullYear(), 2099);
  assert.match(await use("coder", "change_thread", { thread: id, action: "cancel" }), /Cancelled/);
  assert.equal(app.store.threads.get(id)?.outcome, "cancelled");
  assert.match(app.store.threads.get(id)!.report!.result, /main chat of Test agent/);
});

test("an agent cannot change another agent's thread, and the orchestrator only those it created", async (t) => {
  const { app, use } = await openChats(t);
  const foreign = addThread(app, "other", { tonight: true });
  const delegated = addThread(app, "other", { tonight: true, by: chatOf(app, "ritma").id });
  for (const thread of [foreign, delegated, chatOf(app, "coder").id, "unknown"]) {
    assert.match(await use("coder", "change_thread", { thread, action: "cancel" }), /no thread with this id/);
  }
  assert.match(await use("ritma", "change_thread", { thread: foreign, action: "cancel" }), /no thread with this id/);
  const listed = await use("ritma", "list_agents");
  assert.ok(listed.includes(delegated) && !listed.includes(foreign));
  assert.match(await use("ritma", "change_thread", { thread: delegated, action: "cancel" }), /Cancelled/);
  assert.equal(app.store.threads.get(foreign)?.status, "todo");
  assert.equal(app.runtime.toolIn("agent:coder:work", "change_thread"), undefined);
});

test("an agent answers a question, labelled as not from the user, and nothing else", async (t) => {
  const { app, use } = await openChats(t);
  const id = addThread(app, "coder", { task: "ask" });
  await until("it asks", () => app.store.threads.get(id)?.needsYou?.kind === "question");
  const answer = { thread: id, action: "answer", text: "Blue" };

  app.store.threads.setCostAllowance(id, 0);
  assert.match(await use("coder", "change_thread", answer), /Only the user can let it continue/);
  assert.equal(app.store.threads.get(id)?.costAllowance, 0);
  app.store.threads.setCostAllowance(id, 1);
  assert.match(await use("coder", "change_thread", answer), /Answered/);
  const thread = await until("it finishes", () =>
    app.store.threads.get(id)?.status === "done" ? app.store.threads.get(id) : undefined,
  );
  assert.match(thread.report!.result, /The user did not write this\.\n\nBlue/);
  assert.match(await use("coder", "change_thread", answer), /not waiting for an answer/);

  const limited = addThread(app, "coder", { task: "ask" });
  await until("it asks", () => app.store.threads.get(limited)?.needsYou);
  app.store.threads.setNeedsYou(limited, { kind: "budget", detail: "limit" });
  assert.match(await use("coder", "change_thread", { ...answer, thread: limited }), /not waiting for an answer/);
});
