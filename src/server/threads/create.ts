import { randomUUID } from "node:crypto";
import type { ThreadKind, When } from "../../shared/types.ts";
import type { App } from "../app.ts";
import { requireModel } from "../models.ts";
import type { StoredThread } from "../store/threads.ts";
import { agentOf } from "./lookup.ts";
import { startWaitingThreads } from "./start.ts";
import { timingOf } from "./timing.ts";

export type ThreadRequest = {
  agentId: string;
  title: string;
  task: string;
  model: string | null;
  createdByThread: string | null;
  origin?: string;
  queue?: string;
  when?: When;
  by?: string;
  pageNote?: string;
};

const TITLE_LENGTH = 80;

export function titleFrom(task: string): string {
  const line = task.trim().split("\n")[0] ?? "";
  return line.length > TITLE_LENGTH ? `${line.slice(0, TITLE_LENGTH - 1)}…` : line;
}

export function createThread(app: App, request: ThreadRequest): StoredThread {
  const origin = request.origin ?? `request:${randomUUID()}`;
  const existing = app.store.threads.byOrigin(origin);
  if (existing) return existing;
  const agent = agentOf(app, { agentId: request.agentId, kind: "work" });
  requireModel(app, request.model);
  const id = randomUUID();
  app.store.threads.insert({
    id,
    origin,
    queue: request.queue ?? null,
    agentId: agent.id,
    kind: "work",
    title: request.title || titleFrom(request.task),
    task: request.task,
    model: request.model,
    createdByThread: request.createdByThread,
    ...timingOf(app, request.when ?? { kind: "now" }),
    status: "todo",
    costAllowance: agent.budget.cost_per_thread,
    createdAt: app.now(),
  });
  app.store.events.record(id, app.now(), "created", {
    by: request.by ?? (request.createdByThread ? "agent" : "you"),
    ...(request.pageNote ? { pageNote: request.pageNote } : {}),
  });
  app.changed();
  void startWaitingThreads(app);
  return app.store.threads.get(id)!;
}

const ROUTINE_ORIGIN = "routine:";

export const routineOrigin = (agentId: string, routineId: string, run: string | number) =>
  `${ROUTINE_ORIGIN}${agentId}:${routineId}:${run}`;

export const reportsWithoutAnswer = ({ createdByThread, origin }: StoredThread) =>
  createdByThread !== null && origin.startsWith(ROUTINE_ORIGIN);

export const chatOrigin = (agentId: string) => `chat:${agentId}`;

type NewChat = { agentId: string; kind: Exclude<ThreadKind, "work">; title: string; origin?: string };

export function insertChat(app: App, { agentId, kind, title, origin }: NewChat): StoredThread {
  const id = randomUUID();
  app.store.threads.insert({
    id,
    origin: origin ?? `${kind}:${id}`,
    agentId,
    queue: null,
    kind,
    title,
    task: "",
    model: null,
    createdByThread: null,
    notBefore: null,
    night: false,
    status: "doing",
    costAllowance: Number.MAX_VALUE,
    createdAt: app.now(),
  });
  return app.store.threads.get(id)!;
}

export function ensureChat(app: App, agentId: string): StoredThread {
  const origin = chatOrigin(agentId);
  return app.store.threads.byOrigin(origin) ?? insertChat(app, { agentId, kind: "chat", title: "Chat", origin });
}
