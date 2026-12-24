import type { ConnectorSummary } from "../../shared/connectors.ts";
import type { PluginDraftSummary } from "../../shared/plugins.ts";
import type { AgentSummary, AppState, Approval, ConfigProblem, NeedsYou, ThreadSummary } from "../../shared/types.ts";

type Owner = { agent: AgentSummary | undefined };
type FromThread = Owner & { thread: ThreadSummary; needsYou: NeedsYou };

export type InboxItem = { key: string } & (
  | (Owner & { kind: "approval"; approval: Approval; thread: ThreadSummary | undefined })
  | (FromThread & { kind: "question" })
  | (FromThread & { kind: "stopped" })
  | { kind: "secret"; name: string; message: string }
  | { kind: "sign-in"; agent: AgentSummary; connector: ConnectorSummary }
  | (Owner & { kind: "draft"; draft: PluginDraftSummary })
  | { kind: "chatgpt" }
  | { kind: "problem"; problem: ConfigProblem }
);

const agentWithId = (state: AppState, id: string) => state.agents.find((agent) => agent.id === id);

function approvalItems(state: AppState): InboxItem[] {
  return state.approvals.map((approval) => ({
    kind: "approval",
    key: `approval-${approval.id}`,
    approval,
    agent: agentWithId(state, approval.agentId),
    thread: state.threads.find((thread) => thread.id === approval.threadId),
  }));
}

function threadItems(state: AppState, kind: "question" | "stopped"): InboxItem[] {
  return state.threads.flatMap((thread) => {
    const { needsYou } = thread;
    if (!needsYou || (needsYou.kind === "question") !== (kind === "question")) return [];
    return [{ kind, key: `thread-${thread.id}`, thread, needsYou, agent: agentWithId(state, thread.agentId) }];
  });
}

function secretItems({ problems }: AppState): InboxItem[] {
  const messages = new Map<string, string>();
  for (const { secret, message } of problems) if (secret && !messages.has(secret)) messages.set(secret, message);
  return [...messages].map(([name, message]) => ({ kind: "secret", key: `secret-${name}`, name, message }));
}

function signInItems({ agents, connectors }: AppState): InboxItem[] {
  return connectors.flatMap((connector) => {
    const waiting = agents.filter(({ servers }) =>
      servers.some(({ name, status }) => name === connector.id && status === "needs_sign_in"),
    );
    return waiting.map((agent): InboxItem => ({
      kind: "sign-in",
      key: `sign-in-${agent.id}-${connector.id}`,
      agent,
      connector,
    }));
  });
}

function draftItems(state: AppState): InboxItem[] {
  return state.pluginDrafts.map((draft) => ({
    kind: "draft",
    key: `draft-${draft.id}`,
    draft,
    agent: agentWithId(state, draft.agentId),
  }));
}

function chatGPTItems({ chatgpt }: AppState): InboxItem[] {
  return chatgpt.status === "signed_out" || chatgpt.status === "waiting" ? [{ kind: "chatgpt", key: "chatgpt" }] : [];
}

function problemItems({ problems }: AppState): InboxItem[] {
  return problems
    .filter(({ secret }) => !secret)
    .map((problem, index) => ({ kind: "problem", key: `problem-${index}-${problem.path}`, problem }));
}

export function inboxItems(state: AppState): InboxItem[] {
  return [
    ...approvalItems(state),
    ...threadItems(state, "question"),
    ...threadItems(state, "stopped"),
    ...secretItems(state),
    ...signInItems(state),
    ...draftItems(state),
    ...chatGPTItems(state),
    ...problemItems(state),
  ];
}

export const countInbox = (state: AppState): number => inboxItems(state).length;
