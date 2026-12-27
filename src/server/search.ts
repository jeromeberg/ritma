import { setImmediate as nextTurn } from "node:timers/promises";
import { matcherOf, type SearchResults } from "../shared/search.ts";
import type { Message, ToolRequest } from "../shared/types.ts";
import type { App } from "./app.ts";
import type { IndexedMessage } from "./store/search.ts";
import { conversationOf } from "./threads/lookup.ts";
import { FINISH_THREAD } from "./tools/threadTools.ts";

const MAX_MESSAGES = 20;
const MAX_THREADS = 5;

function reportTexts(calls: ToolRequest[]): string[] {
  const report = calls.find(({ name }) => name === FINISH_THREAD)?.arguments;
  return [report?.done, report?.result, report?.unresolved].filter((text) => typeof text === "string");
}

function searchableText(message: Message): string {
  if (message.type === "user" && message.source === "user") return message.text;
  if (message.type === "assistant") return [message.text, ...reportTexts(message.calls)].filter(Boolean).join("\n");
  return "";
}

function toIndexed(message: Message): IndexedMessage[] {
  const text = searchableText(message);
  return text ? [{ id: message.id, at: message.at, text }] : [];
}

async function indexNextPage(app: App, threadId: string, conversationId: number): Promise<boolean> {
  const indexed = app.store.search.newestIndexed(threadId);
  const { messages, newest, hasLater } = await app.runtime.messagesAfter(conversationId, indexed);
  if (app.closing() || newest === indexed) return false;
  app.store.search.add(threadId, messages.flatMap(toIndexed), newest);
  return hasLater;
}

async function indexThread(app: App, threadId: string) {
  if (app.closing() || app.store.threads.get(threadId)?.kind === "quick") return;
  const conversationId = conversationOf(app, threadId);
  if (conversationId === null) return;
  while (!app.closing() && (await indexNextPage(app, threadId, conversationId))) await nextTurn();
}

export async function indexMessages(app: App, threadId: string) {
  try {
    await app.lock(`search:${threadId}`, () => indexThread(app, threadId));
  } catch {
    if (!app.closing()) app.reportError("Some messages could not be added to the search. The next start tries again.");
  }
}

export async function indexMissingMessages(app: App) {
  for (const threadId of app.store.search.threadsToIndex()) {
    await nextTurn();
    if (app.closing()) return;
    await indexMessages(app, threadId);
  }
}

export function search(app: App, query: string): SearchResults {
  const matches = matcherOf(query);
  return {
    threads: app.store.search
      .workThreads()
      .filter(({ title }) => matches(title))
      .slice(0, MAX_THREADS),
    messages: app.store.search.messages(query, MAX_MESSAGES),
  };
}
