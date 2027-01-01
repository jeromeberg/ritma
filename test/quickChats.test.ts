import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { matchingCommands, parseCommand } from "../src/client/commands.ts";
import type { App } from "../src/server/app.ts";
import { addBookmark } from "../src/server/bookmarks.ts";
import { createServer } from "../src/server/http/server.ts";
import { describeState } from "../src/server/http/state.ts";
import { collectProblems } from "../src/server/problems.ts";
import type { Script, ScriptedRequest } from "../src/server/runtime/scripted.ts";
import { indexMissingMessages, search } from "../src/server/search.ts";
import { clearChat } from "../src/server/threads/clear.ts";
import { cancelThread, continueThread, sendMessage, stopChat } from "../src/server/threads/control.ts";
import { createThread } from "../src/server/threads/create.ts";
import { QUICK_CHAT_ID } from "../src/server/threads/quickChats.ts";
import { startQuickChat } from "../src/server/threads/startQuickChat.ts";
import type { ThreadSummary } from "../src/shared/types.ts";
import {
  agentYaml,
  createDataDirectory,
  lastMessage,
  openTestApp,
  textsOf,
  toolResults,
  until,
} from "./support/app.ts";
import { callTool } from "./support/callTool.ts";
import { startEndpoint } from "./support/endpoint.ts";
import { openSignedInServer } from "./support/server.ts";

const HOUR = 60 * 60 * 1_000;
const PASSWORD = "correct horse";
const ritma = {
  agents: { ritma: { memory: "Likes tea", prompt: "You are Ritma" } },
  secrets: { APP_PASSWORD: PASSWORD },
};
const echo: Script = (request) => ({ text: `answer to ${lastMessage(request).text}` });

const statusOf = (app: App, id: string) => app.store.threads.get(id)?.status;
const isAnswered = (app: App, id: string) => until("it is answered", () => statusOf(app, id) === "done");
const listed = (app: App) => describeState(app).quickChats.map(({ id }) => id);

async function ask(app: App, text: string): Promise<string> {
  const id = await startQuickChat(app, text);
  await isAnswered(app, id);
  return id;
}

function createClock() {
  let time = Date.now();
  return { now: () => time, pass: (duration: number) => void (time += duration) };
}

function holdAnswers() {
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  const script: Script = async () => {
    await released;
    return { text: "late answer" };
  };
  return { script, release: () => release() };
}

test("a quick chat answers with a short prompt and only web tools", async (t) => {
  const requests: ScriptedRequest[] = [];
  const script: Script = (request, signal) => {
    requests.push(request);
    return echo(request, signal);
  };
  const { app } = await openTestApp(t, createDataDirectory(t, ritma), script);
  const id = await ask(app, "What is a fjord?\nBriefly.");
  assert.deepEqual(await textsOf(app, id), ["What is a fjord?\nBriefly.", "answer to What is a fjord?\nBriefly."]);
  assert.deepEqual(requests[0]!.tools, ["web_fetch"]);
  assert.match(requests[0]!.system, /quick, temporary chat[^]*untrusted/i);
  assert.match(requests[0]!.system, new RegExp(String(new Date().getFullYear())));
  assert.doesNotMatch(requests[0]!.system, /tea|You are Ritma|memory|workspace|skill/i);

  await app.config.editGlobalFile(() => "web_search: { backend: tavily, api_key_env: SEARCH_KEY }\n");
  await sendMessage(app, id, "And a second question");
  await isAnswered(app, id);
  assert.deepEqual(requests.at(-1)!.tools.toSorted(), ["web_fetch", "web_search"]);
  assert.equal(requests.at(-1)!.messages[0]!.text, "What is a fjord?\nBriefly.");

  const state = describeState(app);
  assert.deepEqual(
    state.quickChats.map(({ title, agentId }) => [title, agentId]),
    [["What is a fjord?", QUICK_CHAT_ID]],
  );
  assert.equal(
    state.threads.some((thread) => thread.id === id),
    false,
  );
  assert.deepEqual(
    state.agents.map((agent) => agent.id),
    ["ritma"],
  );
});

test("a tool call of a quick chat goes through permissions", async (t) => {
  const script: Script = (request) =>
    toolResults(request).length > 0
      ? { text: "done" }
      : { calls: [{ name: "web_fetch", arguments: { url: "http://10.0.0.1/" } }] };
  const { app } = await openTestApp(t, createDataDirectory(t, ritma), script);
  const id = await ask(app, "look it up");
  const types = app.store.events.ofThread(id).map(({ type }) => type);
  assert.ok(types.includes("allowed by configuration"));
  assert.deepEqual(app.store.approvals.pending(), []);
});

test("the model setting applies to later messages, and Ritma's model is the default", async (t) => {
  const endpoint = await startEndpoint(t, () => ({ text: "from the endpoint" }));
  const config = { providers: { compatible: { local: endpoint.provider } } };
  const { app } = await openTestApp(t, createDataDirectory(t, { ...ritma, config }), echo);
  const { call } = await openSignedInServer(t, app, PASSWORD);
  const setModel = (temporary_chats: object) => call("PATCH", "/api/config/options", { temporary_chats });

  const id = await ask(app, "one");
  assert.equal(endpoint.requests.length, 0);

  assert.equal((await setModel({ model: "local/small" })).status, 200);
  await sendMessage(app, id, "two");
  await isAnswered(app, id);
  assert.equal(endpoint.requests.length, 1);

  assert.equal((await setModel({ model: "nonsense" })).status, 409);
  assert.equal(app.config.global.temporary_chats.model, "local/small");

  assert.equal((await setModel({ model: "local/missing" })).status, 200);
  await assert.rejects(startQuickChat(app, "three"), /local\/missing for quick chats is not available/);
  assert.ok(collectProblems(app).some(({ message }) => message.includes("local/missing")));
  await sendMessage(app, id, "four");
  const needsYou = await until("the error shows", () => app.store.threads.get(id)?.needsYou);
  assert.equal(needsYou.kind, "error");
  assert.match(needsYou.detail, /missing/);
  assert.deepEqual(listed(app), [id]);

  assert.equal((await setModel({})).status, 200);
  assert.equal(app.config.global.temporary_chats.model, undefined);
  await continueThread(app, id);
  await isAnswered(app, id);
  assert.equal((await textsOf(app, id)).at(-1), "answer to four");
});

test("a quick chat vanishes 24 hours after its last message, also after a restart", async (t) => {
  const clock = createClock();
  const directory = createDataDirectory(t, ritma);
  const first = await openTestApp(t, directory, echo, clock);
  const id = await ask(first.app, "one");
  clock.pass(23 * HOUR);
  await sendMessage(first.app, id, "two");
  await isAnswered(first.app, id);
  clock.pass(23 * HOUR);
  assert.deepEqual(listed(first.app), [id]);

  const { call } = await openSignedInServer(t, first.app, PASSWORD);
  await first.app.checkSchedule();
  let announced = 0;
  first.app.onChange(() => void (announced += 1));
  clock.pass(2 * HOUR);
  await first.app.checkSchedule();
  assert.equal(announced, 1);

  assert.deepEqual(listed(first.app), []);
  assert.equal((await call("GET", `/api/threads/${id}`)).status, 409);
  assert.deepEqual(JSON.parse((await call("GET", `/api/threads/${id}/messages`)).body).messages, []);
  assert.equal((await call("GET", `/api/threads/${id}/inspection`)).status, 409);
  await assert.rejects(sendMessage(first.app, id, "three"), /has expired/);
  await first.close();

  const second = await openTestApp(t, directory, echo, clock);
  assert.deepEqual(listed(second.app), []);
  await assert.rejects(sendMessage(second.app, id, "three"), /has expired/);
});

test("a quick chat does not vanish while it answers, but does after an error", async (t) => {
  const clock = createClock();
  const { script, release } = holdAnswers();
  const failOrWait: Script = (request, signal) =>
    lastMessage(request).text === "break" ? { error: "invalid request" } : script(request, signal);
  const { app } = await openTestApp(t, createDataDirectory(t, ritma), failOrWait, clock);
  const failed = await startQuickChat(app, "break");
  await until("the error shows", () => app.store.threads.get(failed)?.needsYou?.kind === "error");
  const slow = await startQuickChat(app, "wait");
  clock.pass(25 * HOUR);
  assert.deepEqual(listed(app), [slow]);
  release();
  await isAnswered(app, slow);
  clock.pass(23 * HOUR);
  assert.deepEqual(listed(app), [slow]);
  clock.pass(2 * HOUR);
  assert.deepEqual(listed(app), []);
});

test("an answer cut off by a restart is finished", async (t) => {
  const directory = createDataDirectory(t, ritma);
  let asked = false;
  const first = await openTestApp(t, directory, async (_request, signal) => {
    asked = true;
    await new Promise((resolve) => signal.addEventListener("abort", resolve));
    return { text: "never" };
  });
  const id = await startQuickChat(first.app, "one");
  await until("the model is asked", () => asked);
  await first.close();
  const second = await openTestApp(t, directory, echo);
  await isAnswered(second.app, id);
  assert.deepEqual(await textsOf(second.app, id), ["one", "answer to one"]);
  assert.deepEqual(second.app.errors(), []);
});

test("a quick chat can be stopped and written to again, but not cancelled or cleared", async (t) => {
  const { script, release } = holdAnswers();
  const { app } = await openTestApp(t, createDataDirectory(t, ritma), script);
  const id = await startQuickChat(app, "wait");
  await assert.rejects(cancelThread(app, id), /Only an unfinished thread/);
  await assert.rejects(clearChat(app, id), /Only a main chat/);
  await stopChat(app, id);
  await isAnswered(app, id);
  release();
  await sendMessage(app, id, "again");
  await isAnswered(app, id);
  assert.equal((await textsOf(app, id)).at(-1), "late answer");
});

test("quick chats are not searched and cannot be bookmarked", async (t) => {
  const { app } = await openTestApp(t, createDataDirectory(t, ritma), echo);
  const { call } = await openSignedInServer(t, app, PASSWORD);
  const id = await ask(app, "zebra crossing");
  await indexMissingMessages(app);
  assert.deepEqual(search(app, "zebra"), { threads: [], messages: [] });
  assert.equal(app.store.search.newestIndexed(id), 0);

  const { messages } = await app.runtime.messagesBefore(app.store.threads.get(id)!.conversationId!, undefined);
  const messageId = messages.find(({ type }) => type === "user")!.id;
  await assert.rejects(addBookmark(app, id, messageId), /cannot be bookmarked/);
  assert.equal((await call("POST", "/api/bookmarks", { threadId: id, messageId })).status, 409);
  assert.deepEqual(app.store.bookmarks.all(), []);
});

async function openPricedApp(t: TestContext, now: () => number) {
  const { provider } = await startEndpoint(t, () => ({ text: "hello" }));
  const priced = {
    ...provider,
    models: [{ id: "small", context_window: 1_000_000, price: { input: 2_000, output: 2_000 } }],
  };
  const config = { providers: { compatible: { local: priced } }, temporary_chats: { model: "local/small" } };
  return openTestApp(t, createDataDirectory(t, { ...ritma, config }), echo, { now });
}

test("the cost is recorded and limited each month", async (t) => {
  let time = Date.UTC(2026, 0, 31, 12);
  const { app } = await openPricedApp(t, () => time);
  const id = await ask(app, "one");
  assert.ok(describeState(app).quickChats[0]!.cost.dollars > 0);
  for (let spent = 0; spent < 30; spent = app.store.usage.ofMonth(QUICK_CHAT_ID, "2026-01").dollars) {
    await sendMessage(app, id, "more");
    await isAnswered(app, id);
  }
  await assert.rejects(sendMessage(app, id, "again"), /Quick chats spent .* limit is \$30\.00/);
  await assert.rejects(startQuickChat(app, "new"), /Quick chats spent/);
  assert.deepEqual(listed(app), [id]);
  assert.equal(app.store.usage.ofMonth("ritma", "2026-01").dollars, 0);
  time = Date.UTC(2026, 1, 1, 8);
  await ask(app, "a new month");
});

test("the endpoint needs a sign-in and leaves nothing behind when it refuses", async (t) => {
  const { app } = await openTestApp(t, createDataDirectory(t, ritma), echo);
  const server = await createServer(app);
  t.after(() => server.close());
  const headers = { host: "localhost", origin: "http://localhost" };
  const unsigned = await server.inject({ method: "POST", url: "/api/quick-chats", headers, payload: { text: "hi" } });
  assert.equal(unsigned.statusCode, 401);

  const { call } = await openSignedInServer(t, app, PASSWORD);
  const start = (text: string, files: object[] = []) => call("POST", "/api/quick-chats", { text, files });
  const file = (name: string, content: Uint8Array) => ({
    name,
    type: "text/plain",
    data: Buffer.from(content).toString("base64"),
  });
  assert.equal((await start("")).status, 400);
  const refused = await start("open this", [file("a.bin", new Uint8Array([1, 0, 255]))]);
  assert.deepEqual([refused.status, /cannot open a\.bin/.test(refused.body)], [409, true]);
  assert.equal(
    app.store.threads.unfinished().some(({ kind }) => kind === "quick"),
    false,
  );

  const accepted = await start("", [file("notes.txt", Buffer.from("milk"))]);
  assert.equal(accepted.status, 200);
  const { id } = JSON.parse(accepted.body) as { id: string };
  await isAnswered(app, id);
  const chat = JSON.parse((await call("GET", `/api/threads/${id}`)).body) as ThreadSummary;
  assert.deepEqual([chat.kind, chat.title], ["quick", "notes.txt"]);
});

test("no agent can take the reserved id or be reached under it", async (t) => {
  const directory = createDataDirectory(t, ritma);
  mkdirSync(join(directory, "agents", QUICK_CHAT_ID), { recursive: true });
  writeFileSync(join(directory, "agents", QUICK_CHAT_ID, "agent.yaml"), agentYaml({ name: "Impostor" }));
  const { app } = await openTestApp(t, directory, echo);
  await ask(app, "one");
  assert.equal(app.config.agents.has(QUICK_CHAT_ID), false);
  assert.ok(collectProblems(app).some(({ path }) => path === `agents/${QUICK_CHAT_ID}`));
  const request = { agentId: QUICK_CHAT_ID, title: "", task: "work", model: null, createdByThread: null };
  assert.throws(() => createThread(app, request), /no longer exists/);
  assert.doesNotMatch((await callTool(app, "ritma", "list_agents", {})).text, /quick/i);
  const { call } = await openSignedInServer(t, app, PASSWORD);
  assert.equal((await call("GET", `/api/agents/${QUICK_CHAT_ID}/settings`)).status, 409);
});

test("a quick chat offers only the commands that need no agent", () => {
  const names = matchingCommands("/", "quick").map(({ name }) => name);
  assert.deepEqual(names, [
    "agent",
    "stop",
    "board",
    "inbox",
    "routines",
    "plugins",
    "connectors",
    "bookmarks",
    "settings",
  ]);
  assert.equal(parseCommand("/remember this", "quick")?.command, undefined);
  assert.equal(parseCommand("/clear", "work")?.command, undefined);
  assert.equal(parseCommand("/clear", "chat")?.command?.name, "clear");
});
