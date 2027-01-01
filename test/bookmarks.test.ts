import assert from "node:assert/strict";
import { test } from "node:test";
import type { App } from "../src/server/app.ts";
import { createServer } from "../src/server/http/server.ts";
import { sendMessage } from "../src/server/threads/control.ts";
import { createThread } from "../src/server/threads/create.ts";
import type { BookmarkedMessage } from "../src/shared/types.ts";
import {
  chatOf,
  createDataDirectory,
  finishCall,
  isWorkThread,
  lastMessage,
  openTestApp,
  until,
} from "./support/app.ts";
import { openSignedInServer } from "./support/server.ts";

const MORE_THAN_VISIBLE = 201;

const storedMessage = (app: App, threadId: string, text: string) =>
  until("the message is stored", async () => {
    const { conversationId } = app.store.threads.get(threadId)!;
    if (conversationId === null) return null;
    const { messages } = await app.runtime.messagesBefore(conversationId, undefined);
    return messages.find((message) => "text" in message && message.text === text);
  });

function finishNewerThreads(app: App, count: number) {
  const later = Date.now() + 1_000;
  for (let index = 0; index < count; index++) {
    const id = `newer-${index}`;
    app.store.threads.insert({
      id,
      agentId: "coder",
      kind: "work",
      title: id,
      task: id,
      origin: id,
      queue: null,
      createdByThread: null,
      model: null,
      notBefore: null,
      night: false,
      parked: false,
      status: "done",
      costAllowance: 1,
      createdAt: later,
    });
    app.store.threads.markDone(id, later);
  }
}

test("a bookmark saved without the time of its message gets it at the next start", async (t) => {
  const directory = createDataDirectory(t, { agents: { coder: {} } });
  const first = await openTestApp(t, directory, () => ({ text: "ok" }));
  const threadId = chatOf(first.app, "coder").id;
  await sendMessage(first.app, threadId, "remember this");
  const message = await storedMessage(first.app, threadId, "remember this");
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

test("the bookmarks page reads whole messages without tool calls, also from older threads", async (t) => {
  const question = `First line\n\n${"a long line ".repeat(40)}\n- last line`;
  const answer = "# Answer\n\n- one\n- two";
  const directory = createDataDirectory(t, { agents: { coder: {} }, secrets: { APP_PASSWORD: "demo" } });
  const { app } = await openTestApp(t, directory, (request) => {
    if (!isWorkThread(request)) return { text: answer };
    return lastMessage(request).role === "user" ? { text: "Work is done", ...finishCall() } : {};
  });
  const { call } = await openSignedInServer(t, app, "demo");
  const chatId = chatOf(app, "coder").id;
  await sendMessage(app, chatId, question);
  const asked = await storedMessage(app, chatId, question);
  const answered = await storedMessage(app, chatId, answer);
  const { id: threadId } = createThread(app, {
    agentId: "coder",
    title: "Old work",
    task: "work",
    model: null,
    createdByThread: null,
  });
  const worked = await storedMessage(app, threadId, "Work is done");
  await until("the thread is done", () => app.store.threads.get(threadId)?.status === "done");
  finishNewerThreads(app, MORE_THAN_VISIBLE);
  assert.ok(!app.store.threads.visible().some(({ id }) => id === threadId));

  for (const [thread, { id }] of [
    [chatId, asked],
    [chatId, answered],
    [threadId, worked],
  ] as const)
    assert.equal((await call("POST", "/api/bookmarks", { threadId: thread, messageId: id })).status, 200);
  app.store.bookmarks.add({
    threadId: chatId,
    messageId: 999_999,
    messageAt: null,
    excerpt: "gone",
    createdAt: 0,
  });

  const { status, body } = await call("GET", "/api/bookmarks/messages");
  assert.equal(status, 200);
  const loaded = new Map((JSON.parse(body) as BookmarkedMessage[]).map((each) => [each.messageId, each]));
  const chat = { agentId: "coder", kind: "chat", title: chatOf(app, "coder").title };
  assert.equal(loaded.size, 4);
  assert.deepEqual(loaded.get(asked.id), { messageId: asked.id, thread: chat, message: asked });
  assert.deepEqual(loaded.get(answered.id), { messageId: answered.id, thread: chat, message: answered });
  assert.ok(worked.type === "assistant" && worked.calls.length === 1);
  assert.deepEqual(loaded.get(worked.id), {
    messageId: worked.id,
    thread: { agentId: "coder", kind: "work", title: "Old work" },
    message: { ...worked, calls: [] },
  });
  assert.deepEqual(loaded.get(999_999), { messageId: 999_999, thread: chat, message: null });
});

test("bookmarked messages are only read after signing in", async (t) => {
  const directory = createDataDirectory(t, { agents: { coder: {} }, secrets: { APP_PASSWORD: "demo" } });
  const { app } = await openTestApp(t, directory, () => ({ text: "ok" }));
  const server = await createServer(app);
  t.after(() => server.close());
  assert.equal((await server.inject({ url: "/api/bookmarks/messages" })).statusCode, 401);
});
