import assert from "node:assert/strict";
import { test } from "node:test";
import { sendMessage } from "../src/server/threads/control.ts";
import { chatOf, createDataDirectory, openTestApp, until } from "./support/app.ts";

test("a bookmark saved without the time of its message gets it at the next start", async (t) => {
  const directory = createDataDirectory(t, { agents: { coder: {} } });
  const first = await openTestApp(t, directory, () => ({ text: "ok" }));
  const threadId = chatOf(first.app, "coder").id;
  await sendMessage(first.app, threadId, "remember this");
  const message = await until("it is stored", async () => {
    const { conversationId } = chatOf(first.app, "coder");
    if (conversationId === null) return null;
    const { messages } = await first.app.runtime.messagesBefore(conversationId, undefined);
    return messages.find((each) => each.type === "user" && each.text === "remember this");
  });
  first.app.store.bookmarks.add({
    threadId,
    messageId: message.id,
    messageAt: null,
    excerpt: "remember this",
    createdAt: 1,
  });
  first.app.store.bookmarks.add({ threadId, messageId: 999_999, messageAt: null, excerpt: "gone", createdAt: 0 });
  await first.close();

  const second = await openTestApp(t, directory, () => ({ text: "ok" }));
  assert.ok(message.at);
  assert.deepEqual(
    second.app.store.bookmarks.all().map(({ messageAt }) => messageAt),
    [message.at, null],
  );
  assert.deepEqual(second.app.errors(), []);
});
