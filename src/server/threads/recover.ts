import type { App } from "../app.ts";
import type { StoredThread } from "../store/threads.ts";
import { findAgent } from "./lookup.ts";
import { settleThread } from "./settle.ts";
import { startWaitingThreads, submitTask } from "./start.ts";

async function recoverThread(app: App, thread: StoredThread) {
  if (thread.outcome === "cancelled" && thread.conversationId !== null) await app.runtime.abort(thread.conversationId);
  else if (thread.kind === "work" && !thread.outcome) await submitTask(app, thread);
  await settleThread(app, thread.id);
}

export async function recoverThreads(app: App) {
  for (const thread of app.store.threads.unfinished()) {
    if (thread.conversationId === null || !findAgent(app, thread)) continue;
    await recoverThread(app, thread).catch((error) => app.reportError(`Could not recover "${thread.title}": ${error}`));
  }
  app.runtime.resume();
  await startWaitingThreads(app);
}
