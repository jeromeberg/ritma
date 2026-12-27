import type { NeedsYou } from "../../shared/types.ts";
import type { App } from "../app.ts";
import type { ConversationStatus } from "../runtime/types.ts";
import type { StoredThread } from "../store/threads.ts";
import { finishThread } from "./finish.ts";
import { askForYou } from "./needsYou.ts";
import { startWaitingThreads } from "./start.ts";
import { recordUsage } from "./usage.ts";

function reasonToAsk(thread: StoredThread, { failure, lastText }: ConversationStatus): NeedsYou | undefined {
  if (failure?.reason === "turn_limit")
    return { kind: "budget", detail: `The run reached its limit of ${failure.detail}.` };
  if (failure?.reason === "aborted") return undefined;
  if (failure) return { kind: "error", detail: failure.detail || failure.reason };
  return thread.kind === "work" ? { kind: "question", detail: lastText } : undefined;
}

async function settle(app: App, thread: StoredThread) {
  await recordUsage(app, thread);
  if (thread.conversationId === null || thread.status !== "doing") return;
  const status = await app.runtime.status(thread.conversationId);
  if (status.busy) return;
  app.store.approvals.withdrawForThread(thread.id, app.now());
  if (thread.outcome) return finishThread(app, thread);
  if (thread.needsYou) return;
  const needsYou = reasonToAsk(thread, status);
  if (needsYou) return askForYou(app, thread, needsYou);
  if (thread.kind === "quick") await finishThread(app, thread);
}

export async function settleThread(app: App, threadId: string) {
  await app.lock(threadId, async () => {
    const thread = app.store.threads.get(threadId);
    if (thread) await settle(app, thread);
  });
  app.changed();
  await startWaitingThreads(app);
}
