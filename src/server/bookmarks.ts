import type { Message } from "../shared/types.ts";
import type { App } from "./app.ts";
import { UserError } from "./errors.ts";
import { conversationOf } from "./threads/lookup.ts";

const EXCERPT_LENGTH = 200;

async function findMessage(app: App, threadId: string, messageId: number): Promise<Message | undefined> {
  const conversationId = conversationOf(app, threadId);
  const page = conversationId === null ? undefined : await app.runtime.messagesBefore(conversationId, messageId + 1);
  return page?.messages.find(({ id }) => id === messageId);
}

export async function addBookmark(app: App, threadId: string, messageId: number) {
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
