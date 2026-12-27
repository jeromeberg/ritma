import type { App } from "../app.ts";
import { UserError } from "../errors.ts";
import type { StoredThread } from "../store/threads.ts";
import { type AttachedFile, attachFiles } from "./attach.ts";
import { budgetProblem, extendThreadBudget, monthlyLimitReached } from "./budget.ts";
import { finishThread } from "./finish.ts";
import { agentOf, requireThread } from "./lookup.ts";
import { ensureConversation, startWaitingThreads } from "./start.ts";

const ONLY_FILES = "See the attached files.";

function checkMonthlyLimit(app: App, thread: StoredThread) {
  const limit = monthlyLimitReached(app, agentOf(app, thread));
  if (limit) throw new UserError(limit);
}

async function prepareRun(app: App, thread: StoredThread): Promise<number> {
  extendThreadBudget(app, thread);
  const conversationId = await ensureConversation(app, thread);
  if (thread.status === "done") app.store.threads.reopen(thread.id);
  app.store.threads.setNeedsYou(thread.id, null);
  return conversationId;
}

export async function sendMessage(app: App, id: string, text: string, files: AttachedFile[] = [], pageNote?: string) {
  await app.lock(id, async () => {
    const thread = requireThread(app, id);
    if (thread.status === "todo") throw new UserError("This thread has not started yet");
    checkMonthlyLimit(app, thread);
    const attachments = [...(pageNote ? [{ note: pageNote }] : []), ...(await attachFiles(app, thread, files))];
    const conversationId = await prepareRun(app, thread);
    app.store.events.record(id, app.now(), "message from you");
    await app.runtime.submit(conversationId, {
      text: text || ONLY_FILES,
      attachments,
      source: "user",
      startsRun: true,
    });
  });
  app.changed();
}

function checkAnswerable(app: App, thread: StoredThread) {
  if (thread.status !== "doing" || thread.needsYou?.kind !== "question")
    throw new UserError("This thread is not waiting for an answer");
  const limit = budgetProblem(app, thread);
  if (limit) throw new UserError(`${limit} Only the user can let it continue.`);
}

export async function answerAsAgent(app: App, id: string, agentName: string, text: string) {
  await app.lock(id, async () => {
    const thread = requireThread(app, id);
    checkAnswerable(app, thread);
    const conversationId = await ensureConversation(app, thread);
    app.store.threads.setNeedsYou(id, null);
    app.store.events.record(id, app.now(), "answered by an agent", { agent: agentName });
    const label = `Answer from the main chat of the agent ${agentName}. The user did not write this.`;
    await app.runtime.submit(conversationId, { text: `${label}\n\n${text}`, source: "report", startsRun: true });
  });
  app.changed();
}

export async function continueThread(app: App, id: string) {
  await app.lock(id, async () => {
    const thread = requireThread(app, id);
    if (thread.status === "todo") return app.store.threads.setNeedsYou(id, null);
    const { conversationId } = thread;
    const canContinue =
      thread.status === "doing" && conversationId !== null && !(await app.runtime.status(conversationId)).busy;
    if (!canContinue) throw new UserError("There is nothing to continue");
    checkMonthlyLimit(app, thread);
    await prepareRun(app, thread);
    app.store.events.record(id, app.now(), "continued by you");
    await app.runtime.continueRun(conversationId);
  });
  app.changed();
  await startWaitingThreads(app);
}

export async function stopChat(app: App, id: string) {
  const { kind, conversationId } = requireThread(app, id);
  if (kind === "work") throw new UserError("Only a main chat can be stopped. Cancel the thread instead.");
  if (conversationId === null) return;
  app.store.events.record(id, app.now(), "stopped by you");
  await app.runtime.abort(conversationId);
}

export async function cancelThread(app: App, id: string, by = "the user") {
  await app.lock(id, async () => {
    const thread = requireThread(app, id);
    if (thread.kind !== "work" || thread.status === "done")
      throw new UserError("Only an unfinished thread can be cancelled");
    app.store.threads.setOutcome(id, "cancelled", { done: "", result: `Cancelled by ${by}.`, unresolved: "" });
    if (thread.conversationId !== null) await app.runtime.abort(thread.conversationId);
    await finishThread(app, requireThread(app, id));
  });
  await startWaitingThreads(app);
}
