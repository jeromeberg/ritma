import type { App } from "../app.ts";
import type { StoredThread } from "../store/threads.ts";
import { monthlyLimitReached } from "./budget.ts";
import { agentOf, conversationSetup } from "./lookup.ts";
import { isNight } from "./timing.ts";

export async function ensureConversation(app: App, thread: StoredThread): Promise<number> {
  const setup = conversationSetup(app, thread);
  if (thread.conversationId !== null) {
    await app.runtime.configureConversation(thread.conversationId, setup);
    return thread.conversationId;
  }
  const conversationId = await app.runtime.createConversation(setup);
  app.store.threads.setConversation(thread.id, conversationId);
  return conversationId;
}

function pageNoteOf(app: App, { id }: StoredThread): string | undefined {
  const note = app.store.events.ofThread(id).find(({ type }) => type === "created")?.data.pageNote;
  return typeof note === "string" ? note : undefined;
}

export async function submitTask(app: App, thread: StoredThread) {
  const conversationId = await ensureConversation(app, thread);
  const note = pageNoteOf(app, thread);
  await app.runtime.submit(conversationId, {
    text: thread.task,
    attachments: note ? [{ note }] : [],
    source: "user",
    requestId: `start:${thread.id}`,
    startsRun: true,
  });
}

async function startThread(app: App, thread: StoredThread) {
  const limit = monthlyLimitReached(app, agentOf(app, thread));
  if (limit) return app.store.threads.setNeedsYou(thread.id, { kind: "budget", detail: limit, at: app.now() });
  await ensureConversation(app, thread);
  app.store.threads.markDoing(thread.id, app.now());
  app.store.events.record(thread.id, app.now(), "started");
  await submitTask(app, app.store.threads.get(thread.id)!);
}

async function startNext(app: App): Promise<boolean> {
  if (app.closing() || app.store.threads.countRunning() >= app.config.global.limits.running_threads) return false;
  const next = app.store.threads.nextWaiting(app.now(), isNight(app));
  if (!next) return false;
  await app.lock(next.id, async () => {
    const thread = app.store.threads.get(next.id);
    if (thread?.status !== "todo") return;
    await startThread(app, thread).catch((error) => {
      app.store.threads.setNeedsYou(thread.id, {
        kind: "error",
        detail: String(error.message ?? error),
        at: app.now(),
      });
    });
  });
  app.changed();
  return true;
}

export function startWaitingThreads(app: App): Promise<void> {
  return app.lock("start", async () => {
    while (await startNext(app));
  });
}
