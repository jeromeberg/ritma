import type { App } from "../app.ts";
import type { StoredThread } from "../store/threads.ts";
import type { ThreadActions, ThreadChange } from "../tools/threadTools.ts";
import { answerAsAgent, cancelThread } from "./control.ts";
import { createThread } from "./create.ts";
import { rescheduleThread } from "./postpone.ts";
import { agentOf, threadOfConversation } from "./lookup.ts";
import { parseWhen } from "./timing.ts";

function describe(thread: StoredThread, showsDetails: boolean): string {
  const state = thread.outcome ?? (thread.needsYou ? "waiting for the user" : thread.status);
  const id = showsDetails ? ` [${thread.id}]` : "";
  const report = showsDetails && thread.report ? `\n  ${thread.report.result}` : "";
  return `- ${thread.title} (${state})${id}${report}`;
}

function describeList(threads: StoredThread[], showsDetails: (thread: StoredThread) => boolean): string {
  return threads.length === 0
    ? "No threads yet."
    : threads.map((thread) => describe(thread, showsDetails(thread))).join("\n");
}

function threadToChange(app: App, chat: StoredThread, id: string): StoredThread {
  const thread = app.store.threads.get(id);
  const isAllowed = thread?.kind === "work" && (thread.agentId === chat.agentId || thread.createdByThread === chat.id);
  if (!isAllowed)
    throw new Error("There is no thread with this id that you may change. Use an id from list_threads or list_agents.");
  return thread;
}

async function changeThread(
  app: App,
  chat: StoredThread,
  { thread: id, action, when, text }: ThreadChange,
): Promise<string> {
  const { title } = threadToChange(app, chat, id);
  const { name } = agentOf(app, chat);
  if (action === "cancel") {
    await cancelThread(app, id, `the main chat of ${name}`);
    return `Cancelled "${title}".`;
  }
  if (action === "reschedule") {
    if (!when) throw new Error("Give the new time in when");
    await rescheduleThread(app, id, parseWhen(app, when));
    return `Moved "${title}" to ${when}.`;
  }
  if (!text) throw new Error("Give the answer in text");
  await answerAsAgent(app, id, name, text);
  return `Answered "${title}".`;
}

export function threadActions(app: App): ThreadActions {
  const threadOf = (conversationId: number) => threadOfConversation(app, conversationId);
  return {
    start(conversationId, callTaskId, { title, task, when, agent }) {
      const chat = threadOf(conversationId);
      const agentId = agent ?? chat.agentId;
      const { id } = createThread(app, {
        agentId,
        title,
        task,
        model: null,
        createdByThread: chat.id,
        origin: `call:${callTaskId}`,
        when: parseWhen(app, when),
      });
      return `Created the thread "${title}" [${id}] for ${agentId}, to run ${when}. Its report will arrive as a message.`;
    },
    list: (conversationId) => describeList(app.store.threads.ofAgent(threadOf(conversationId).agentId), () => true),
    listAgents(conversationId) {
      const chat = threadOf(conversationId);
      const others = [...app.config.agents.values()].filter(({ id }) => id !== chat.agentId);
      const isMine = (thread: StoredThread) => thread.createdByThread === chat.id;
      return (
        others
          .map(
            ({ id, name, description }) =>
              `${id}: ${name}. ${description}\n${describeList(app.store.threads.ofAgent(id), isMine)}`,
          )
          .join("\n\n") || "There are no other agents yet."
      );
    },
    change: (conversationId, request) => changeThread(app, threadOf(conversationId), request),
    finish(conversationId, outcome, report) {
      app.store.threads.setOutcome(threadOf(conversationId).id, outcome, report);
    },
  };
}
