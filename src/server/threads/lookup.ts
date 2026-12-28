import type { Thread } from "../../shared/types.ts";
import type { App } from "../app.ts";
import type { AgentConfig } from "../config/schema.ts";
import type { AgentSandbox } from "../containers/open.ts";
import { UserError } from "../errors.ts";
import { modelOf } from "../models.ts";
import type { ConversationSetup } from "../runtime/types.ts";
import type { StoredThread } from "../store/threads.ts";
import { hasExpired, quickChatProfile } from "./quickChats.ts";

type Owned = Pick<Thread, "agentId" | "kind">;

export function requireThread(app: App, id: string): StoredThread {
  const thread = app.store.threads.get(id);
  if (!thread) throw new UserError("This thread does not exist");
  if (hasExpired(app, thread)) throw new UserError("This quick chat has expired. Start a new one.");
  return thread;
}

export function threadOfConversation(app: App, conversationId: number): StoredThread {
  const thread = app.store.threads.byConversation(conversationId);
  if (!thread) throw new Error("This conversation has no thread");
  return thread;
}

export function conversationOf(app: App, threadId: string): number | null {
  const thread = app.store.threads.get(threadId);
  return thread && !hasExpired(app, thread) ? thread.conversationId : null;
}

export function toolsetOf({ agentId, kind }: Owned): string {
  return `agent:${agentId}:${kind}`;
}

export const findAgent = (app: App, { agentId, kind }: Owned): AgentConfig | undefined =>
  kind === "quick" ? quickChatProfile(app) : app.config.agents.get(agentId);

export function agentOf(app: App, thread: Owned): AgentConfig {
  const agent = findAgent(app, thread);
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

export function conversationSetup(app: App, thread: StoredThread): ConversationSetup {
  const agent = agentOf(app, thread);
  return {
    model: thread.model ?? modelOf(app.config, agent),
    thinking: thread.thinking ?? agent.thinking,
    toolset: toolsetOf(thread),
    turnsPerRun: agent.budget.turns_per_run,
  };
}
