import { setImmediate as letOthersRun } from "node:timers/promises";
import type { Bookmark, BookmarkedMessage, Message } from "../shared/types.ts";
import type { App } from "./app.ts";
import { UserError } from "./errors.ts";
import { conversationOf } from "./threads/lookup.ts";

const EXCERPT_LENGTH = 200;

async function findMessage(app: App, threadId: string, messageId: number): Promise<Message | undefined> {
  const conversationId = conversationOf(app, threadId);
  return conversationId === null ? undefined : app.runtime.message(conversationId, messageId);
}

function withoutToolsAndThinking(message: Message | undefined): Message | null {
  if (message?.type === "user") return message;
  return message?.type === "assistant" ? { ...message, thinking: "", calls: [] } : null;
}

async function readBookmarked(app: App, { threadId, messageId }: Bookmark): Promise<BookmarkedMessage> {
  const thread = app.store.threads.get(threadId);
  const message = await findMessage(app, threadId, messageId).catch(() => undefined);
  return {
    messageId,
    thread: thread ? { agentId: thread.agentId, kind: thread.kind, title: thread.title } : null,
    message: withoutToolsAndThinking(message),
  };
}

export async function bookmarkedMessages(app: App): Promise<BookmarkedMessage[]> {
  const messages: BookmarkedMessage[] = [];
  for (const bookmark of app.store.bookmarks.all()) {
    messages.push(await readBookmarked(app, bookmark));
    await letOthersRun();
  }
  return messages;
}

export async function addBookmark(app: App, threadId: string, messageId: number) {
  if (app.store.threads.get(threadId)?.kind === "quick")
    throw new UserError("Messages of a quick chat cannot be bookmarked");
  const message = await findMessage(app, threadId, messageId);
  if (!message || !("text" in message)) throw new UserError("This message does not exist");
  const excerpt = message.text.replace(/\s+/g, " ").trim().slice(0, EXCERPT_LENGTH);
  app.store.bookmarks.add({ threadId, messageId, messageAt: message.at, excerpt, createdAt: app.now() });
  app.changed();
}

export async function addMissingMessageTimes(app: App) {
  for (const { id, threadId, messageId, messageAt } of app.store.bookmarks.all()) {
    if (messageAt !== null) continue;
    const message = await findMessage(app, threadId, messageId);
    if (message?.at) app.store.bookmarks.setMessageTime(id, message.at);
  }
}
