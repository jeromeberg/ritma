import type { Thread } from "../../shared/types.ts";
import type { App } from "../app.ts";
import type { AgentConfig } from "../config/schema.ts";
import type { AgentSandbox } from "../containers/open.ts";
import { UserError } from "../errors.ts";
import type { ConversationSetup } from "../runtime/types.ts";
import type { StoredThread } from "../store/threads.ts";

export function requireThread(app: App, id: string): StoredThread {
  const thread = app.store.threads.get(id);
  if (!thread) throw new UserError("This thread does not exist");
  return thread;
}

export function threadOfConversation(app: App, conversationId: number): StoredThread {
  const thread = app.store.threads.byConversation(conversationId);
  if (!thread) throw new Error("This conversation has no thread");
  return thread;
}

export const conversationOf = (app: App, threadId: string): number | null =>
  app.store.threads.get(threadId)?.conversationId ?? null;

export function toolsetOf({ agentId, kind }: Pick<Thread, "agentId" | "kind">): string {
  return `agent:${agentId}:${kind}`;
}

export function agentOf(app: App, thread: Pick<Thread, "agentId">): AgentConfig {
  const agent = app.config.agents.get(thread.agentId);
  if (!agent) throw new UserError(`The agent ${thread.agentId} no longer exists`);
  return agent;
}

export function workingDirectory({ kind, id }: Pick<Thread, "kind" | "id">): string {
  return kind === "chat" ? "/workspace/chat" : `/workspace/threads/${id}`;
}

export const hasWorkspace = ({ tools }: AgentConfig): boolean => tools.includes("shell") || tools.includes("files");

export function sandboxOf(app: App, agent: AgentConfig): AgentSandbox {
  return {
    agentId: agent.id,
    network: agent.network || agent.computer,
    computer: agent.computer,
    limits: app.config.global.limits.container,
  };
}

export function conversationSetup(app: App, thread: Thread): ConversationSetup {
  const agent = agentOf(app, thread);
  return {
    model: thread.model ?? agent.model,
    thinking: agent.thinking,
    toolset: toolsetOf(thread),
    turnsPerRun: agent.budget.turns_per_run,
  };
}
