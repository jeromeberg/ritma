import type { ThreadSummary } from "../shared/types.ts";

export const chatOf = (threads: ThreadSummary[], agentId: string) =>
  threads.find((thread) => thread.kind === "chat" && thread.agentId === agentId);
