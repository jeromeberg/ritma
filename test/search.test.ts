import assert from "node:assert/strict";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import type { App } from "../src/server/app.ts";
import { describeState } from "../src/server/http/state.ts";
import type { ScriptedRequest } from "../src/server/runtime/scripted.ts";
import { search } from "../src/server/search.ts";
import { openStore } from "../src/server/store/index.ts";
import { clearChat } from "../src/server/threads/clear.ts";
import { sendMessage } from "../src/server/threads/control.ts";
import { createThread } from "../src/server/threads/create.ts";
import type { SearchResults, SnippetPart } from "../src/shared/search.ts";
import type { ThreadSummary } from "../src/shared/types.ts";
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

const PASSWORD = "correct horse";

const plainText = (snippet: SnippetPart[]) => snippet.map(({ text }) => text).join("");
const found = (app: App, query: string) => search(app, query).messages.map(({ snippet }) => plainText(snippet));
const matched = (app: App, query: string) =>
  search(app, query).messages.map(({ snippet }) => snippet.filter(({ isMatch }) => isMatch).map(({ text }) => text));

const agents = (...ids: string[]) => ({
  agents: Object.fromEntries(ids.map((id) => [id, {}])),
  secrets: { APP_PASSWORD: PASSWORD },
});

async function ask(app: App, text: string) {
  const threadId = chatOf(app, "coder").id;
  await sendMessage(app, threadId, text);
  await until("the run is indexed", async () => {
    const { conversationId } = chatOf(app, "coder");
    if (conversationId === null || (await app.runtime.status(conversationId)).busy) return false;
    const { newest } = await app.runtime.messagesAfter(conversationId, app.store.search.newestIndexed(threadId));
    return newest === app.store.search.newestIndexed(threadId);
  });
  return threadId;
}

function openStoreAt(t: TestContext, messages: string[]) {
  const store = openStore(join(createDataDirectory(t, { agents: {} }), "search.sqlite"));
  t.after(store.close);
  addThread(store, "one", 1);
  store.search.add(
    "one",
    messages.map((text, index) => ({ id: index + 1, at: index, text })),
    messages.length,
  );
  return (query: string) => store.search.messages(query, 20).map(({ snippet }) => plainText(snippet));
}

function addThread(store: App["store"], id: string, createdAt: number, agentId = "coder") {
  store.threads.insert({
    id,
    agentId,
    kind: "work",
    title: `Thread ${id}`,
    task: "",
    origin: id,
    queue: null,
    createdByThread: null,
    model: null,
    notBefore: null,
    night: false,
    parked: false,
    status: "todo",
    costAllowance: 1,
    createdAt,
  });
}

function returnToVersionWithoutSearch(directory: string) {
  const database = new DatabaseSync(join(directory, "state/ritma.sqlite"));
  database.exec(`
    DROP TABLE message_search;
    ALTER TABLE threads DROP COLUMN newest_indexed;
    ALTER TABLE threads DROP COLUMN thinking;
    ALTER TABLE threads DROP COLUMN parked;
    PRAGMA user_version = 6;
  `);
  database.close();
}

test("what you and the agent wrote is found, tool calls, notes and reports are not", async (t) => {
  const directory = createDataDirectory(t, agents("coder"));
  const script = (request: ScriptedRequest) => {
    const { role, text } = lastMessage(request);
    if (role === "toolResult") return { text: "The answer is a walrus" };
    if (text.includes("report")) return { text: "noted" };
    return { text: "Let me look", calls: [{ name: "zebra_tool", arguments: { animal: "giraffe" } }] };
  };
  const { app } = await openTestApp(t, directory, script);
  const threadId = chatOf(app, "coder").id;
  await sendMessage(app, threadId, "Which penguin is it?", [], "pelican page note");
  await until("it is indexed", () => found(app, "walrus").length === 1);
  await app.runtime.submit(chatOf(app, "coder").conversationId!, {
    text: "report about a flamingo",
    source: "report",
    startsRun: true,
  });
  await until("the report is answered", () => found(app, "noted").length === 1);

  const [message] = search(app, "penguin").messages;
  assert.equal(message?.threadId, threadId);
  assert.equal(message?.agentId, "coder");
  assert.equal(message?.kind, "chat");
  assert.ok(message?.at);
  assert.deepEqual(message?.snippet, [
    { text: "Which ", isMatch: false },
    { text: "penguin", isMatch: true },
    { text: " is it?", isMatch: false },
  ]);
  assert.equal(found(app, "let me look").length, 1);
  for (const hidden of ["zebra", "giraffe", "unknown", "pelican", "flamingo"])
    assert.deepEqual(found(app, hidden), [], hidden);
  assert.deepEqual(app.errors(), []);
});

test("the report of a thread is found in that thread", async (t) => {
  const directory = createDataDirectory(t, agents("coder"));
  const { app } = await openTestApp(t, directory, () => finishCall("The capybara won"));
  const request = { agentId: "coder", title: "Race", task: "watch", model: null, createdByThread: null };
  const { id } = createThread(app, request);
  await until("it is indexed", () => found(app, "capybara").length === 1);
  assert.equal(search(app, "capybara").messages[0]?.threadId, id);
});

test("all words have to match, the last one as a prefix, without regard to case and accents", (t) => {
  const find = openStoreAt(t, ["Le café est fermé", "CAFE is open", "the cafeteria", "Crème bru\u0302le\u0301e"]);
  assert.deepEqual(find("cafe"), ["the cafeteria", "CAFE is open", "Le café est fermé"]);
  assert.deepEqual(find("CAFÉ ferme"), ["Le café est fermé"]);
  assert.deepEqual(find("fermé cafe\u0301"), ["Le café est fermé"]);
  assert.deepEqual(find("cafe op"), ["CAFE is open"]);
  assert.deepEqual(find("op cafe"), []);
  assert.deepEqual(find("creme brûlée"), ["Crème bru\u0302le\u0301e"]);
});

test("special characters are searched as text and never read as a query", (t) => {
  const find = openStoreAt(t, ['He said "yes" to NEAR and OR', "well-known text:value", "<b>bold</b> & more"]);
  assert.equal(find('"yes"').length, 1);
  assert.equal(find('say"').length, 0);
  assert.equal(find("well-kno").length, 1);
  assert.equal(find("known-well").length, 0);
  assert.equal(find("NEAR OR").length, 1);
  assert.equal(find("yes OR bold").length, 0);
  assert.equal(find("NOT").length, 0);
  assert.equal(find("NEAR(yes bold)").length, 0);
  assert.equal(find("text:value").length, 1);
  assert.equal(find("thread_id:one").length, 0);
  assert.deepEqual(find("<b>"), ["<b>bold</b> & more"]);
  for (const query of ["--", '"', '""', "*", "* *", "(", "^", "\u0000\u0000", "🙂🙂", "\ud800\ud800", "'; DROP"])
    assert.deepEqual(find(query), [], query);
  assert.equal(find("* yes -").length, 1);
  assert.deepEqual(find("a ".repeat(100)), []);
});

test("a snippet of a very long word stays short", (t) => {
  const find = openStoreAt(t, [`start ${"x".repeat(100_000)} ${"y".repeat(100_000)}`]);
  assert.ok(find("xx")[0]!.length < 1_000);
});

test("messages above a cleared mark stay searchable, and several pages are indexed once", async (t) => {
  const directory = createDataDirectory(t, agents("coder"));
  const script = (request: ScriptedRequest) => ({ text: `reply ${lastMessage(request).text}` });
  const first = await openTestApp(t, directory, script);
  const threadId = await ask(first.app, "marmalade");
  await clearChat(first.app, threadId);
  for (let index = 0; index < 60; index++) await ask(first.app, `number${index}x`);
  assert.equal(found(first.app, "marmalade").length, 2);
  await first.close();

  const second = await openTestApp(t, directory, script);
  await ask(second.app, "afterwards");
  assert.equal(found(second.app, "marmalade").length, 2);
  assert.equal(found(second.app, "number7x").length, 2);
  await second.close();

  returnToVersionWithoutSearch(directory);
  const third = await openTestApp(t, directory, script);
  await until("the old messages are indexed", () => found(third.app, "afterwards").length === 2);
  assert.equal(found(third.app, "marmalade").length, 2);
  assert.equal(found(third.app, "number7x").length, 2);
  assert.deepEqual(matched(third.app, "number59"), [["number59x"], ["number59x"]]);
  assert.deepEqual(third.app.errors(), []);
});

test("closing during the first indexing is clean, and the next start finishes it", async (t) => {
  const directory = createDataDirectory(t, agents("coder"));
  const script = () => ({ text: "tangerine" });
  const first = await openTestApp(t, directory, script);
  await ask(first.app, "hello");
  await first.close();
  returnToVersionWithoutSearch(directory);

  const second = await openTestApp(t, directory, script);
  await second.close();
  assert.deepEqual(second.app.errors(), []);

  const third = await openTestApp(t, directory, script);
  await until("it is indexed", () => found(third.app, "tangerine").length === 1);
});

test("a message that cannot be indexed breaks nothing and is not quoted in the error", async (t) => {
  const directory = createDataDirectory(t, agents("coder"));
  const { app } = await openTestApp(t, directory, (request) =>
    isWorkThread(request) ? finishCall() : { text: "fine" },
  );
  const { add } = app.store.search;
  app.store.search.add = () => {
    throw new Error("clementine");
  };
  const { id } = createThread(app, {
    agentId: "coder",
    title: "Broken index",
    task: "clementine",
    model: null,
    createdByThread: null,
  });
  await until("the thread ends", () => app.store.threads.get(id)?.status === "done");
  await until("the error is reported", () => app.errors().length > 0);
  assert.doesNotMatch(JSON.stringify(app.errors()), /clementine/);
  app.store.search.add = add;
  await ask(app, "again");
  assert.equal(found(app, "again").length, 1);
});

test("a finished thread beyond the newest 200 can be found and opened", async (t) => {
  const directory = createDataDirectory(t, agents("coder"));
  const { app } = await openTestApp(t, directory, () => ({ text: "ok" }));
  addThread(app.store, "Élan", 1);
  app.store.threads.markDone("Élan", 1);
  for (let index = 0; index < 200; index++) {
    addThread(app.store, `new ${index}`, index + 2);
    app.store.threads.markDone(`new ${index}`, index + 2);
  }
  assert.ok(!describeState(app).threads.some(({ id }) => id === "Élan"));

  const { call } = await openSignedInServer(t, app, PASSWORD);
  const results = JSON.parse((await call("GET", "/api/search?text=elan")).body) as SearchResults;
  assert.deepEqual(results.threads, [{ id: "Élan", agentId: "coder", title: "Thread Élan", createdAt: 1 }]);
  const opened = await call("GET", `/api/threads/${encodeURIComponent("Élan")}`);
  const thread = JSON.parse(opened.body) as ThreadSummary;
  assert.equal(thread.status, "done");
  assert.deepEqual(Object.keys(thread).sort(), Object.keys(describeState(app).threads[0]!).sort());
  assert.equal((await call("GET", "/api/threads/none")).status, 409);

  app.store.threads.reopen("Élan");
  assert.ok(describeState(app).threads.some(({ id }) => id === "Élan"));
});

test("messages of a deleted agent are still found", async (t) => {
  const directory = createDataDirectory(t, agents("coder"));
  const { app } = await openTestApp(t, directory, () => ({ text: "ok" }));
  addThread(app.store, "orphan", 1, "deleted");
  app.store.search.add("orphan", [{ id: 1_000_000, at: null, text: "kumquat" }], 1_000_000);
  const [message] = search(app, "kumquat").messages;
  assert.deepEqual([message?.agentId, message?.title, message?.at], ["deleted", "Thread orphan", null]);
});

test("searching needs a sign-in and a query of a sensible length", async (t) => {
  const directory = createDataDirectory(t, agents("coder"));
  const { app } = await openTestApp(t, directory, () => ({ text: "ok" }));
  const { server, call } = await openSignedInServer(t, app, PASSWORD);
  assert.equal((await server.inject({ url: "/api/search?text=hello" })).statusCode, 401);
  assert.equal((await server.inject({ url: `/api/threads/${chatOf(app, "coder").id}` })).statusCode, 401);
  assert.equal((await call("GET", "/api/search?text=hello")).status, 200);
  assert.equal((await call("GET", "/api/search")).status, 400);
  assert.equal((await call("GET", "/api/search?text=%20a%20")).status, 400);
  assert.equal((await call("GET", `/api/search?text=${"a".repeat(201)}`)).status, 400);

  app.store.search.add(
    chatOf(app, "coder").id,
    Array.from({ length: 30 }, (_, index) => ({ id: 1_000 + index, at: index, text: "plum" })),
    2_000,
  );
  const { messages } = JSON.parse((await call("GET", "/api/search?text=plum")).body) as SearchResults;
  assert.deepEqual(
    messages.map(({ id }) => id),
    Array.from({ length: 20 }, (_, index) => 1_029 - index),
  );
});
