import assert from "node:assert/strict";
import { test } from "node:test";
import type { ScriptedRequest } from "../src/server/runtime/scripted.ts";
import { clearChat } from "../src/server/threads/clear.ts";
import { sendMessage } from "../src/server/threads/control.ts";
import { createThread } from "../src/server/threads/create.ts";
import { chatOf, createDataDirectory, isWorkThread, lastMessage, openTestApp, textsOf, until } from "./support/app.ts";

test("clearing a chat removes it from the model's context, also after a restart", async (t) => {
  const directory = createDataDirectory(t, { agents: { coder: { prompt: "You are the coder", memory: "Likes tea" } } });
  const requests: ScriptedRequest[] = [];
  let release = () => {};
  const script = async (request: ScriptedRequest) => {
    requests.push(request);
    const { text } = lastMessage(request);
    if (text === "break") return { error: "invalid request" };
    if (text === "wait") await new Promise<void>((resolve) => (release = resolve));
    return isWorkThread(request) ? { text: "Which one?" } : { text: `answer to ${text}` };
  };
  const first = await openTestApp(t, directory, script);
  const { id } = chatOf(first.app, "coder");
  const ask = async (app: typeof first.app, text: string) => {
    await sendMessage(app, id, text);
    await until(`${text} is answered`, async () => (await textsOf(app, id)).includes(`answer to ${text}`));
    await until("the run ends", async () => !(await app.runtime.status(chatOf(app, "coder").conversationId!)).busy);
  };

  await clearChat(first.app, id);
  await ask(first.app, "the secret is 42");
  await sendMessage(first.app, id, "wait");
  await until("it works", () => requests.at(-1)?.messages.at(-1)?.text === "wait");
  await assert.rejects(clearChat(first.app, id), /Stop it first/);
  release();
  await until(
    "it is idle",
    async () => !(await first.app.runtime.status(chatOf(first.app, "coder").conversationId!)).busy,
  );

  await sendMessage(first.app, id, "break");
  await until("the error shows", () => chatOf(first.app, "coder").needsYou?.kind === "error");
  await clearChat(first.app, id);
  assert.equal(chatOf(first.app, "coder").needsYou, null);
  await first.close();

  const second = await openTestApp(t, directory, script);
  assert.equal(chatOf(second.app, "coder").needsYou, null);
  await ask(second.app, "what is the secret");
  const latest = requests.at(-1)!;
  assert.deepEqual(
    latest.messages.map(({ text }) => text),
    ["what is the secret"],
  );
  assert.match(latest.system, /You are the coder[^]*Likes tea/);

  const { messages } = await second.app.runtime.messagesBefore(chatOf(second.app, "coder").conversationId!, undefined);
  assert.equal(messages.filter(({ type }) => type === "cleared").length, 1);
  assert.ok((await textsOf(second.app, id)).includes("the secret is 42"));

  const work = createThread(second.app, {
    agentId: "coder",
    title: "",
    task: "work",
    model: null,
    createdByThread: null,
  });
  await until("it asks", () => second.app.store.threads.get(work.id)?.needsYou);
  await assert.rejects(clearChat(second.app, work.id), /Only a main chat/);
});
