import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { stringify } from "yaml";
import type { When } from "../src/shared/types.ts";
import type { App } from "../src/server/app.ts";
import type { Script } from "../src/server/runtime/scripted.ts";
import { sendMessage } from "../src/server/threads/control.ts";
import { createThread } from "../src/server/threads/create.ts";
import { rescheduleThread } from "../src/server/threads/postpone.ts";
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
  writeFiles,
} from "./support/app.ts";

const HOUR = 3_600_000;
const parisWinter = (day: number, hour: number, minute = 0) => Date.UTC(2026, 0, day, hour - 1, minute);
const request = (when: When, title = "Night work") => ({
  agentId: "coder",
  title,
  task: "work",
  model: null,
  createdByThread: null,
  when,
});
const threadTitled = (app: App, title: string) =>
  app.store.threads.ofAgent("coder").filter((thread) => thread.title === title);

async function openWithClock(t: TestContext, start: number, script: Script = () => finishCall(), routines?: object) {
  const clock = { now: start };
  const directory = createDataDirectory(t, {
    agents: { coder: { tools: ["web_fetch"], permissions: { web_fetch: "ask" } } },
  });
  if (routines) writeFiles(directory, { "agents/coder/routines.yaml": stringify(routines) });
  const open = () => openTestApp(t, directory, script, { now: () => clock.now });
  return { clock, open, ...(await open()) };
}

test("a thread postponed to tonight starts in the window, not before and not after", async (t) => {
  const { app, clock } = await openWithClock(t, parisWinter(10, 15));
  const { id } = createThread(app, request({ kind: "tonight" }));
  const status = () => app.store.threads.get(id)?.status;
  assert.equal(app.store.threads.get(id)?.notBefore, parisWinter(11, 1));
  for (const time of [parisWinter(10, 23, 59), parisWinter(11, 0, 59), parisWinter(11, 7), parisWinter(11, 12)]) {
    clock.now = time;
    await app.checkSchedule();
    assert.equal(status(), "todo", new Date(time).toISOString());
  }
  clock.now = parisWinter(12, 1);
  await app.checkSchedule();
  await until("it is done", () => status() === "done");
});

test("a thread can wait for a chosen time, move to tonight, or run now", async (t) => {
  const { app, clock } = await openWithClock(t, parisWinter(10, 15));
  const timed = createThread(app, request({ kind: "at", time: clock.now + HOUR }, "timed"));
  const moved = createThread(app, request({ kind: "tonight" }, "moved"));
  await app.checkSchedule();
  assert.equal(app.store.threads.get(timed.id)?.status, "todo");
  await rescheduleThread(app, moved.id, { kind: "now" });
  await until("the moved one is done", () => app.store.threads.get(moved.id)?.status === "done");
  clock.now += HOUR;
  await app.checkSchedule();
  await until("the timed one is done", () => app.store.threads.get(timed.id)?.status === "done");
  await assert.rejects(rescheduleThread(app, timed.id, { kind: "tonight" }), /has not started/);
});

test("a routine missed many times runs exactly once when the server returns", async (t) => {
  const routines = {
    morning: { title: "Morning", schedule: "0 8 * * *", task: "say hello" },
    off: { title: "Off", schedule: "0 8 * * *", task: "x", enabled: false },
  };
  const { app, clock, close, open } = await openWithClock(t, parisWinter(10, 9), () => finishCall(), routines);
  assert.equal(threadTitled(app, "Morning").length, 0);
  assert.equal(app.store.threads.ofAgent("coder").length, 0);
  await close();

  clock.now = parisWinter(15, 12);
  const second = await open();
  await until("it ran", () => threadTitled(second.app, "Morning")[0]?.status === "done");
  await second.app.checkSchedule();
  assert.equal(threadTitled(second.app, "Morning").length, 1);
  await second.close();
  const third = await open();
  assert.equal(threadTitled(third.app, "Morning").length, 1);
  clock.now = parisWinter(16, 8);
  await third.app.checkSchedule();
  assert.equal(threadTitled(third.app, "Morning").length, 2);
  assert.equal(threadTitled(third.app, "Off").length, 0);
});

test("a night thread that waits for approval does not hold up the others", async (t) => {
  const script: Script = (r) => {
    const asks = r.messages.some((message) => message.text === "ask first");
    return asks && toolResults(r).length === 0
      ? { calls: [{ name: "web_fetch", arguments: { url: "http://10.0.0.1/" } }] }
      : finishCall();
  };
  const clock = { now: parisWinter(10, 15) };
  const directory = createDataDirectory(t, {
    agents: { coder: { tools: ["web_fetch"], permissions: { web_fetch: "ask" } } },
    config: { limits: { running_threads: 1 } },
  });
  const { app } = await openTestApp(t, directory, script, { now: () => clock.now });
  const asking = createThread(app, { ...request({ kind: "tonight" }), task: "ask first" });
  const other = createThread(app, request({ kind: "tonight" }));
  clock.now = parisWinter(11, 2);
  await app.checkSchedule();
  await until("the approval waits", () => app.store.approvals.pending().length === 1);
  await until("the other is done", () => app.store.threads.get(other.id)?.status === "done");
  assert.equal(app.store.threads.get(asking.id)?.status, "doing");
});

test("the orchestrator delegates, sees statuses but not private reports, and gets the report", async (t) => {
  let listed = "";
  const script: Script = (r) => {
    if (isWorkThread(r))
      return finishCall(r.messages[0]!.text === "private task" ? "private result" : "delegated result");
    const last = lastMessage(r);
    if (last.role === "toolResult") listed = last.text;
    if (last.text === "delegate it")
      return { calls: [{ name: "delegate", arguments: { agent: "coder", title: "Delegated", task: "do it" } }] };
    if (last.text === "who is there?") return { calls: [{ name: "list_agents", arguments: {} }] };
    return { text: last.text.startsWith("Report from") ? "Thanks." : "ok" };
  };
  const directory = createDataDirectory(t, {
    agents: { ritma: {}, coder: { description: "Writes code", memory: "private memory" } },
  });
  const { app } = await openTestApp(t, directory, script);
  createThread(app, { ...request({ kind: "now" }, "Private"), task: "private task" });
  const chat = chatOf(app, "ritma");
  await sendMessage(app, chat.id, "delegate it");
  await until("the report is read", async () => (await textsOf(app, chat.id)).includes("Thanks."));
  await sendMessage(app, chat.id, "who is there?");
  await until("it listed the agents", () => listed.includes("Writes code"));
  assert.match(listed, /Private \(succeeded\)/);
  assert.match(listed, /delegated result/);
  assert.doesNotMatch(listed, /private result|private memory/);
  assert.equal(app.runtime.toolIn("agent:coder:chat", "delegate"), undefined);
  assert.equal(app.runtime.toolIn("agent:ritma:work", "delegate"), undefined);
});

test("a thread that is not scheduled waits until you run it, also after a restart", async (t) => {
  const { app, clock, close, open } = await openWithClock(t, parisWinter(10, 15));
  const parked = createThread(app, request({ kind: "unscheduled" }, "parked"));
  clock.now = parisWinter(12, 2);
  await app.checkSchedule();
  assert.equal(app.store.threads.get(parked.id)?.status, "todo");
  await close();

  const { app: second } = await open();
  await second.checkSchedule();
  assert.equal(second.store.threads.get(parked.id)?.status, "todo");
  await rescheduleThread(second, parked.id, { kind: "now" });
  await until("it is done", () => second.store.threads.get(parked.id)?.status === "done");
});

test("a thread taken off the schedule does not hold back its queue", async (t) => {
  const { app, clock } = await openWithClock(t, parisWinter(10, 15));
  const later: When = { kind: "at", time: clock.now + HOUR };
  const { id } = createThread(app, { ...request(later), queue: "mail" });
  assert.equal(app.store.threads.hasWaitingIn("mail"), true);
  await rescheduleThread(app, id, { kind: "unscheduled" });
  assert.equal(app.store.threads.hasWaitingIn("mail"), false);
});
