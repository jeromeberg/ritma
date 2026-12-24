import type { MessagePage } from "../shared/protocol.ts";

export function mergePages(newest: MessagePage, shown: MessagePage | undefined): MessagePage {
  const lastId = newest.messages.at(-1)?.id;
  const position = shown?.messages.findIndex(({ id }) => id === lastId) ?? -1;
  if (!shown || position < 0) return newest;
  const older = shown.messages.slice(position + 1);
  return older.length > 0 ? { ...newest, messages: [...newest.messages, ...older], next: shown.next } : newest;
}
