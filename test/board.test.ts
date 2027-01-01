import assert from "node:assert/strict";
import { test } from "node:test";
import { type BoardCards, boardCards, countInboxBeyond } from "../src/client/board/boardCards.ts";
import type { AppState, Approval, NeedsYou, ThreadSummary } from "../src/shared/types.ts";
import type { App } from "../src/server/app.ts";
import { describeState } from "../src/server/http/state.ts";
import { createThread } from "../src/server/threads/create.ts";
import { routineOrigin } from "../src/server/threads/routineOrigin.ts";
import { createDataDirectory, openTestApp } from "./support/app.ts";

const question: NeedsYou = { kind: "question", detail: "Which one?" };
const thread = (id: string, fields: Partial<ThreadSummary> = {}) =>
  ({
    id,
    agentId: "coder",
    kind: "work",
    status: "todo",
    needsYou: null,
    pendingApprovals: 0,
    parked: false,
    notBefore: null,
    routine: null,
    createdAt: 0,
    ...fields,
  }) as ThreadSummary;
const everything = { hiddenAgents: [], showsRoutines: true };
const idsOf = (cards: BoardCards) =>
  Object.fromEntries(Object.entries(cards).map(([column, threads]) => [column, threads.map(({ id }) => id)]));

test("each thread is on one card, and what needs you leaves its column", () => {
  const threads = [
    thread("chat", { kind: "chat", status: "doing", needsYou: question }),
    thread("asking", { status: "doing", needsYou: question }),
    thread("approval", { status: "doing", pendingApprovals: 1 }),
    thread("stuck", { needsYou: { kind: "budget", detail: "limit" } }),
    thread("running", { status: "doing" }),
    thread("finished", { status: "done" }),
  ];
  assert.deepEqual(idsOf(boardCards(threads, everything)), {
    needsYou: ["asking", "approval", "stuck"],
    todo: [],
    doing: ["running"],
    done: ["finished"],
  });
});

test("the next thread to start is first, and those without a time are last", () => {
  const threads = [
    thread("parked", { parked: true }),
    thread("tomorrow", { notBefore: 2_000 }),
    thread("soon", { notBefore: 1_000 }),
    thread("second", { createdAt: 2 }),
    thread("first", { createdAt: 1 }),
  ];
  assert.deepEqual(idsOf(boardCards(threads, everything)).todo, ["first", "second", "soon", "tomorrow", "parked"]);
});

test("filters hide agents and routines, but never a routine that needs you", () => {
  const threads = [
    thread("mine"),
    thread("news", { agentId: "news" }),
    thread("daily", { routine: "morning" }),
    thread("blocked", { routine: "morning", needsYou: question }),
  ];
  const cards = boardCards(threads, { hiddenAgents: ["news"], showsRoutines: false });
  assert.deepEqual([idsOf(cards).todo, idsOf(cards).needsYou], [["mine"], ["blocked"]]);
});

test("the inbox note counts only what the board does not show", () => {
  const asking = thread("asking", { needsYou: question });
  const state = {
    agents: [],
    threads: [asking, thread("chat", { kind: "chat" })],
    approvals: [{ id: 1, threadId: "chat", agentId: "coder" } as Approval],
    connectors: [],
    pluginDrafts: [],
    problems: [],
    chatgpt: { status: "not_used", url: null, error: null },
  } as unknown as AppState;
  assert.equal(countInboxBeyond(state, [asking]), 1);
  assert.equal(countInboxBeyond(state, []), 2);
});

function addDone(app: App, finishedAt: number, origin?: string) {
  const { id } = createThread(app, {
    agentId: "coder",
    title: `${finishedAt}`,
    task: "work",
    model: null,
    createdByThread: null,
    when: { kind: "unscheduled" },
    origin,
  });
  app.store.threads.markDone(id, finishedAt);
  return id;
}

test("threads name their routine, and many runs do not push out other finished threads", async (t) => {
  const { app } = await openTestApp(t, createDataDirectory(t, { agents: { coder: {} } }), () => ({ text: "ok" }));
  const own = addDone(app, 1);
  for (let run = 2; run <= 205; run++) addDone(app, run, routineOrigin("coder", "morning", run));
  const done = describeState(app).threads.filter(({ status }) => status === "done");
  assert.equal(done.length, 201);
  assert.equal(done[0]?.title, "205");
  assert.equal(done[0]?.routine, "morning");
  assert.deepEqual([done.at(-1)?.id, done.at(-1)?.routine], [own, null]);
});
