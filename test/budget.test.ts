import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import type { Script } from "../src/server/runtime/scripted.ts";
import { continueThread, sendMessage } from "../src/server/threads/control.ts";
import { createThread } from "../src/server/threads/create.ts";
import { chatOf, createDataDirectory, finishCall, openTestApp, toolResults, until } from "./support/app.ts";
import { DOLLARS_PER_REPLY, startEndpoint } from "./support/endpoint.ts";

const listForever: Script = () => ({ calls: [{ name: "web_fetch", arguments: { url: "http://10.0.0.1/" } }] });
const request = { agentId: "coder", title: "", task: "work", model: null, createdByThread: null };
const setup = (budget: Record<string, number>) => ({ agents: { coder: { tools: ["web_fetch"], budget } } });

test("a thread stops at its turn limit and continues when told to", async (t) => {
  const script: Script = (r, signal) => (toolResults(r).length >= 5 ? finishCall() : listForever(r, signal));
  const at = Date.now();
  const { app } = await openTestApp(t, createDataDirectory(t, setup({ turns_per_run: 3 })), script, { now: () => at });
  const { id } = createThread(app, request);
  const needsYou = await until("it pauses", () => app.store.threads.get(id)?.needsYou);
  assert.deepEqual(needsYou, { kind: "budget", detail: "The run reached its limit of 3 turns.", at });
  await continueThread(app, id);
  await until("it is done", () => app.store.threads.get(id)?.status === "done");
});

async function openPricedApp(
  t: TestContext,
  budget: Record<string, number>,
  reply: Parameters<typeof startEndpoint>[1],
  now?: () => number,
) {
  const { provider } = await startEndpoint(t, reply);
  const agents = { coder: { model: "local/small", tools: ["web_fetch"], budget } };
  return openTestApp(
    t,
    createDataDirectory(t, { agents, config: { providers: { compatible: { local: provider } } } }),
    () => ({}),
    { now },
  );
}

test("a thread stops at its cost limit; continuing extends it", async (t) => {
  const at = Date.now();
  const callForever = () => ({ call: { name: "web_fetch", arguments: { url: "http://10.0.0.1/" } } });
  const { app } = await openPricedApp(t, { cost_per_thread: 0.025 }, callForever, () => at);
  const { id } = createThread(app, request);
  const needsYou = await until("it pauses", () => app.store.threads.get(id)?.needsYou);
  assert.deepEqual(needsYou, { kind: "budget", detail: "This thread spent $0.03; its limit is $0.03.", at });
  assert.equal(app.store.usage.ofThread(id).dollars.toFixed(2), "0.03");
  await continueThread(app, id);
  await until("it pauses again", () => app.store.threads.get(id)?.needsYou);
  assert.equal(app.store.usage.ofThread(id).dollars.toFixed(2), "0.06");
});

test("the monthly limit refuses new runs until the next month", async (t) => {
  let clock = Date.UTC(2026, 0, 31, 22, 30);
  const { app } = await openPricedApp(
    t,
    { cost_per_month: DOLLARS_PER_REPLY / 2 },
    () => ({ text: "hello" }),
    () => clock,
  );
  const chat = chatOf(app, "coder");
  await sendMessage(app, chat.id, "hi");
  await until("the cost is recorded", () => app.store.usage.ofThread(chat.id).dollars > 0);
  await assert.rejects(sendMessage(app, chat.id, "again"), /spent .* this month/);
  const { id } = createThread(app, request);
  await until("the thread is held", () => app.store.threads.get(id)?.needsYou?.kind === "budget");
  clock = Date.UTC(2026, 0, 31, 23, 30);
  await sendMessage(app, chat.id, "February has started in Paris");
});

test("a model without a price shows an unknown cost", async (t) => {
  const { app } = await openTestApp(t, createDataDirectory(t, { agents: { coder: {} } }), () => ({ text: "hello" }));
  const chat = chatOf(app, "coder");
  await sendMessage(app, chat.id, "hi");
  const cost = await until(
    "usage is recorded",
    () => app.store.usage.ofThread(chat.id).tokens > 0 && app.store.usage.ofThread(chat.id),
  );
  assert.equal(cost.hasUnknown, true);
  assert.equal(cost.dollars, 0);
});
