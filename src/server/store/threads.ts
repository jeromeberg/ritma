import type { DatabaseSync, SQLOutputValue } from "node:sqlite";
import type { ThinkingLevel } from "../../shared/agents.ts";
import type { NeedsYou, Outcome, Report, Thread, ThreadKind, ThreadStatus } from "../../shared/types.ts";
import { ROUTINE_ORIGIN } from "../threads/routineOrigin.ts";
import type { Timing } from "../threads/timing.ts";

export type StoredThread = Thread & {
  origin: string;
  conversationId: number | null;
  costAllowance: number;
  thinking: ThinkingLevel | null;
};

export type NewThread = {
  id: string;
  agentId: string;
  kind: ThreadKind;
  title: string;
  task: string;
  origin: string;
  queue: string | null;
  createdByThread: string | null;
  model: string | null;
  notBefore: number | null;
  night: boolean;
  parked: boolean;
  status: ThreadStatus;
  costAllowance: number;
  createdAt: number;
};

type Row = Record<string, SQLOutputValue>;

const VISIBLE_DONE_THREADS = 200;
const IS_RECENTLY_DONE = `id IN (
  SELECT id FROM (
    SELECT id, ROW_NUMBER() OVER (PARTITION BY origin LIKE '${ROUTINE_ORIGIN}%' ORDER BY finished_at DESC) AS position
    FROM threads WHERE kind != 'quick' AND status = 'done'
  ) WHERE position <= ?
)`;
const IS_NEXT_IN_QUEUE =
  "(queue IS NULL OR NOT EXISTS (SELECT 1 FROM threads AS earlier WHERE earlier.queue = threads.queue AND earlier.status = 'doing'))";
const HAS_PENDING_APPROVAL = "EXISTS (SELECT 1 FROM approvals WHERE thread_id = threads.id AND status = 'pending')";
const IS_ANSWERING = "(status = 'doing' AND needs_you IS NULL)";
const LAST_ACTIVITY = "COALESCE(finished_at, (SELECT MAX(at) FROM events WHERE thread_id = threads.id))";

function parseJson<T>(value: SQLOutputValue | undefined): T | null {
  return typeof value === "string" ? (JSON.parse(value) as T) : null;
}

function toThread(row: Row): StoredThread {
  return {
    id: row.id as string,
    agentId: row.agent_id as string,
    kind: row.kind as ThreadKind,
    title: row.title as string,
    task: row.task as string,
    origin: row.origin as string,
    createdByThread: row.created_by_thread as string | null,
    conversationId: row.conversation_id as number | null,
    model: row.model as string | null,
    thinking: row.thinking as ThinkingLevel | null,
    notBefore: row.not_before as number | null,
    night: row.night === 1,
    parked: row.parked === 1,
    status: row.status as ThreadStatus,
    outcome: row.outcome as Outcome | null,
    report: parseJson<Report>(row.report),
    needsYou: parseJson<NeedsYou>(row.needs_you),
    costAllowance: row.cost_allowance as number,
    createdAt: row.created_at as number,
    startedAt: row.started_at as number | null,
    finishedAt: row.finished_at as number | null,
  };
}

export function createThreadStore(database: DatabaseSync) {
  const findOne = (where: string, value: string | number) => {
    const row = database.prepare(`SELECT * FROM threads WHERE ${where}`).get(value);
    return row && toThread(row);
  };
  const findMany = (clause: string, ...values: (string | number)[]) =>
    database
      .prepare(`SELECT * FROM threads ${clause}`)
      .all(...values)
      .map(toThread);

  return {
    insert(thread: NewThread) {
      database
        .prepare(
          `INSERT INTO threads (id, agent_id, kind, title, task, origin, queue, created_by_thread, model, not_before, night, parked, status, cost_allowance, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          thread.id,
          thread.agentId,
          thread.kind,
          thread.title,
          thread.task,
          thread.origin,
          thread.queue,
          thread.createdByThread,
          thread.model,
          thread.notBefore,
          Number(thread.night),
          Number(thread.parked),
          thread.status,
          thread.costAllowance,
          thread.createdAt,
        );
    },
    removeUnstarted(id: string) {
      database.prepare("DELETE FROM threads WHERE id = ? AND conversation_id IS NULL").run(id);
    },
    get: (id: string) => findOne("id = ?", id),
    byOrigin: (origin: string) => findOne("origin = ?", origin),
    byConversation: (conversationId: number) => findOne("conversation_id = ?", conversationId),
    nextWaiting: (now: number, isNight: boolean) =>
      findMany(
        `WHERE status = 'todo' AND parked = 0 AND needs_you IS NULL AND (not_before IS NULL OR not_before <= ?) AND (night = 0 OR ?) AND ${IS_NEXT_IN_QUEUE} ORDER BY created_at, rowid LIMIT 1`,
        now,
        Number(isNight),
      )[0],
    hasWaitingIn: (queue: string) => findOne("status = 'todo' AND parked = 0 AND queue = ?", queue) !== undefined,
    unfinished: () => findMany("WHERE status = 'doing' ORDER BY created_at, rowid"),
    unfinishedOf: (agentId: string) =>
      findMany("WHERE agent_id = ? AND kind != 'quick' AND status != 'done' ORDER BY created_at, rowid", agentId),
    ofAgent: (agentId: string) =>
      findMany("WHERE agent_id = ? AND kind = 'work' ORDER BY created_at DESC, rowid DESC LIMIT 50", agentId),
    visible: () => [
      ...findMany("WHERE kind != 'quick' AND status != 'done' ORDER BY created_at DESC, rowid DESC"),
      ...findMany(`WHERE ${IS_RECENTLY_DONE} ORDER BY finished_at DESC`, VISIBLE_DONE_THREADS),
    ],
    quickChats: (activeSince: number) =>
      findMany(
        `WHERE kind = 'quick' AND (${IS_ANSWERING} OR ${LAST_ACTIVITY} > ?) ORDER BY ${LAST_ACTIVITY} DESC, rowid DESC`,
        activeSince,
      ),
    countRunning(): number {
      const row = database
        .prepare(
          `SELECT COUNT(*) AS running FROM threads WHERE kind = 'work' AND status = 'doing' AND needs_you IS NULL AND NOT ${HAS_PENDING_APPROVAL}`,
        )
        .get();
      return row?.running as number;
    },
    setConversation(id: string, conversationId: number) {
      database.prepare("UPDATE threads SET conversation_id = ? WHERE id = ?").run(conversationId, id);
    },
    setThinking(id: string, level: ThinkingLevel) {
      database.prepare("UPDATE threads SET thinking = ? WHERE id = ?").run(level, id);
    },
    setTiming(id: string, { notBefore, night, parked }: Timing) {
      database
        .prepare("UPDATE threads SET not_before = ?, night = ?, parked = ? WHERE id = ?")
        .run(notBefore, Number(night), Number(parked), id);
    },
    markDoing(id: string, at: number) {
      database
        .prepare("UPDATE threads SET status = 'doing', started_at = COALESCE(started_at, ?) WHERE id = ?")
        .run(at, id);
    },
    setNeedsYou(id: string, needsYou: NeedsYou | null) {
      database.prepare("UPDATE threads SET needs_you = ? WHERE id = ?").run(needsYou && JSON.stringify(needsYou), id);
    },
    setCostAllowance(id: string, dollars: number) {
      database.prepare("UPDATE threads SET cost_allowance = ? WHERE id = ?").run(dollars, id);
    },
    setOutcome(id: string, outcome: Outcome, report: Report) {
      database
        .prepare("UPDATE threads SET outcome = ?, report = ? WHERE id = ? AND outcome IS NULL")
        .run(outcome, JSON.stringify(report), id);
    },
    markDone(id: string, at: number) {
      database
        .prepare("UPDATE threads SET status = 'done', needs_you = NULL, finished_at = ? WHERE id = ?")
        .run(at, id);
    },
    reopen(id: string) {
      database
        .prepare("UPDATE threads SET status = 'doing', outcome = NULL, report = NULL, finished_at = NULL WHERE id = ?")
        .run(id);
    },
  };
}
