import type { App } from "../app.ts";
import type { PendingCall, Verdict } from "../runtime/types.ts";
import { toolsetOf } from "../threads/lookup.ts";
import { startWaitingThreads } from "../threads/start.ts";
import { decide } from "./decide.ts";

const deny = (reason: string): Verdict => ({ decision: "deny", reason });

function requestApproval(app: App, threadId: string, call: PendingCall, detail: string) {
  const { callId, callTaskId, name: tool, arguments: args } = call;
  const created = app.store.approvals.insertOnce({
    threadId,
    callTaskId,
    callId,
    tool,
    arguments: args,
    detail,
    createdAt: app.now(),
  });
  if (!created) return;
  app.store.events.record(threadId, app.now(), "approval requested", { tool, callId });
  void startWaitingThreads(app);
}

export function authorize(app: App, call: PendingCall, answer: boolean | undefined): Verdict {
  const thread = app.store.threads.byConversation(call.conversationId);
  const agent = thread && app.config.agents.get(thread.agentId);
  const tool = thread && app.runtime.toolIn(toolsetOf(thread), call.name);
  if (!thread || !agent || !tool) return deny("This tool is not available");

  const decision = decide(agent, tool);
  const record = (type: string) =>
    app.store.events.record(thread.id, app.now(), type, { tool: call.name, callId: call.callId });
  if (answer !== undefined && app.store.approvals.settle(call.callTaskId, answer ? "allowed" : "denied", app.now())) {
    record(answer ? "approved by you" : "denied by you");
  }
  app.changed();

  if (decision === "deny") {
    record("denied by configuration");
    return deny("The agent's configuration denies this tool");
  }
  if (decision === "allow") {
    record("allowed by configuration");
    return { decision: "allow" };
  }
  const detail = tool.describeCall?.(call.arguments) ?? "";
  if (answer === undefined) {
    requestApproval(app, thread.id, call, detail);
    return { decision: "ask" };
  }
  if (answer && app.store.approvals.byCallTask(call.callTaskId)?.detail !== detail) {
    record("refused because it changed after your approval");
    return deny("What this call would do changed after the user approved it. Look at the current state and ask again.");
  }
  return answer ? { decision: "allow" } : deny("The user denied this call");
}
