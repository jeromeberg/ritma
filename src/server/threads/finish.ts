import type { App } from "../app.ts";
import type { StoredThread } from "../store/threads.ts";
import { monthlyLimitReached } from "./budget.ts";
import { reportsWithoutAnswer } from "./create.ts";
import { agentOf } from "./lookup.ts";
import { ensureConversation } from "./start.ts";

function describeReport({ title, outcome, report }: StoredThread): string {
  const paragraphs = [
    `Report from the thread "${title}" (${outcome}).`,
    `Done: ${report?.done || "-"}`,
    `Result:\n\n${report?.result || "-"}`,
  ];
  if (report?.unresolved) paragraphs.push(`Unresolved: ${report.unresolved}`);
  return paragraphs.join("\n\n");
}

async function reportToCreator(app: App, thread: StoredThread, finishCount: number) {
  const creator = thread.createdByThread && app.store.threads.get(thread.createdByThread);
  if (!creator || !app.config.agents.has(creator.agentId)) return;
  const conversationId = await ensureConversation(app, creator);
  await app.runtime.submit(conversationId, {
    text: describeReport(thread),
    source: "report",
    requestId: `report:${thread.id}:${finishCount}`,
    startsRun: !reportsWithoutAnswer(thread) && !monthlyLimitReached(app, agentOf(app, creator)),
  });
}

export async function finishThread(app: App, thread: StoredThread) {
  await reportToCreator(app, thread, app.store.events.count(thread.id, "finished"));
  app.store.approvals.withdrawForThread(thread.id, app.now());
  app.store.threads.markDone(thread.id, app.now());
  app.store.events.record(thread.id, app.now(), "finished", { outcome: thread.outcome });
  app.changed();
}
