import { matcherOf, type MessageMatch, type ThreadMatch } from "../../shared/search.ts";
import type { AgentSummary, AppState } from "../../shared/types.ts";
import { chatOf } from "../chatOf.ts";
import { messageLink, threadLink } from "../useLocation.ts";

const MAX_AGENTS = 5;
const MAX_THREADS = 5;

export type Result = { key: string; link: string; agentId: string } & (
  | { type: "agent"; agent: AgentSummary }
  | { type: "thread"; thread: ThreadMatch }
  | { type: "message"; message: MessageMatch }
);

export function findAgents(state: AppState, query: string): Result[] {
  const matches = matcherOf(query);
  return state.agents
    .filter(({ id, name }) => matches(`${name} ${id}`))
    .flatMap((agent): Result[] => {
      const chat = chatOf(state.threads, agent.id);
      return chat
        ? [{ type: "agent", key: `agent-${agent.id}`, link: threadLink(chat.id), agentId: agent.id, agent }]
        : [];
    })
    .slice(0, MAX_AGENTS);
}

export function findThreads(state: AppState, query: string, fromServer: ThreadMatch[]): Result[] {
  const matches = matcherOf(query);
  const recent = state.threads.filter(({ kind, title }) => kind === "work" && matches(title));
  const older = fromServer.filter(({ id }) => !recent.some((thread) => thread.id === id));
  return [...recent, ...older].slice(0, MAX_THREADS).map((thread) => ({
    type: "thread",
    key: `thread-${thread.id}`,
    link: threadLink(thread.id),
    agentId: thread.agentId,
    thread,
  }));
}

export const toMessageResult = (message: MessageMatch): Result => ({
  type: "message",
  key: `message-result-${message.id}`,
  link: messageLink(message.threadId, message.id),
  agentId: message.agentId,
  message,
});
