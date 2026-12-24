import type { ToolRequest } from "../../shared/types.ts";
import type { App } from "../app.ts";
import type { StoredThread } from "../store/threads.ts";
import { budgetProblem } from "./budget.ts";
import { askForYou } from "./needsYou.ts";
import { toolsetOf } from "./lookup.ts";
import { recordUsage } from "./usage.ts";

function uncertainCalls(app: App, thread: StoredThread, interrupted: ToolRequest[]): ToolRequest[] {
  return interrupted.filter(
    ({ name }) => (app.runtime.toolIn(toolsetOf(thread), name)?.effect ?? "outside") === "outside",
  );
}

function describeUncertain(calls: ToolRequest[]): string {
  const list = calls.map(({ name, arguments: args }) => `${name} ${JSON.stringify(args)}`).join("; ");
  return `The server stopped while this was running, so it may or may not have happened: ${list}. It was not run again. Check, then tell the agent how to go on.`;
}

export async function afterRound(
  app: App,
  conversationId: number,
  interrupted: ToolRequest[],
): Promise<"continue" | "stop"> {
  const thread = app.store.threads.byConversation(conversationId);
  if (!thread) return "stop";
  await recordUsage(app, thread);
  app.changed();
  const uncertain = uncertainCalls(app, thread, interrupted);
  if (uncertain.length > 0) {
    askForYou(app, thread, { kind: "uncertain", detail: describeUncertain(uncertain) });
    return "stop";
  }
  if (thread.outcome) return "stop";
  const problem = budgetProblem(app, thread);
  if (!problem) return "continue";
  askForYou(app, thread, { kind: "budget", detail: problem });
  return "stop";
}
