import assert from "node:assert/strict";
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { SCRIPTED_MODEL } from "../src/server/runtime/scripted.ts";
import { describeState } from "../src/server/http/state.ts";
import { sendMessage } from "../src/server/threads/control.ts";
import { chatOf, createDataDirectory, openTestApp, textsOf, until } from "./support/app.ts";
import { openSignedInServer } from "./support/server.ts";

const settings = { model: SCRIPTED_MODEL, avatar: "braids", color: "violet" };

test("an agent is created in the interface, and never takes over another's id", async (t) => {
  const directory = createDataDirectory(t, { agents: { coder: {} }, secrets: { APP_PASSWORD: "demo" } });
  const { app } = await openTestApp(t, directory, ({ system }) => ({
    text: system.includes("You read books") ? "Bonjour" : "No prompt",
  }));
  const { server, call } = await openSignedInServer(t, app, "demo");
  const create = (values: object) => call("POST", "/api/agents", { ...settings, ...values });

  const signedOut = await server.inject({
    method: "POST",
    url: "/api/agents",
    payload: { ...settings, name: "Thief" },
    headers: { host: "localhost", origin: "http://localhost" },
  });
  assert.equal(signedOut.statusCode, 401);

  const created = await create({ name: "Été: Reader", prompt: "You read books", tools: ["web_fetch"] });
  assert.equal(created.status, 200, created.body);
  const agent = app.config.agents.get("ete-reader");
  assert.deepEqual(
    [agent?.name, agent?.avatar, agent?.color, agent?.tools, agent?.network, agent?.permissions],
    ["Été: Reader", "braids", "violet", ["web_fetch"], false, {}],
  );
  assert.equal(chatOf(app, "ete-reader").id, JSON.parse(created.body).chatId);
  assert.deepEqual(
    (await app.config.history("ete-reader")).map(({ author, message }) => [author, message]),
    [["user", "Create ete-reader"]],
  );
  await sendMessage(app, chatOf(app, "ete-reader").id, "hello");
  await until("it answers with its prompt", async () =>
    (await textsOf(app, chatOf(app, "ete-reader").id)).includes("Bonjour"),
  );

  assert.equal((await create({ name: "Builder", tools: ["shell"], computer: true, desktop: true })).status, 200);
  const builder = app.config.agents.get("builder");
  assert.deepEqual([builder?.computer, builder?.desktop, builder?.network], [true, true, false]);
  assert.equal((await create({ name: "Screenless", desktop: true })).status, 409);

  assert.equal((await create({ name: "Coder" })).status, 409);
  assert.equal((await create({ name: "ete reader" })).status, 409);
  assert.equal((await create({ name: "../../escape" })).status, 200);
  assert.ok(app.config.agents.has("escape"));
  assert.equal((await create({ name: "日本" })).status, 409);
  assert.equal((await create({ name: "Lost", model: "scripted/none" })).status, 409);
  assert.equal((await create({ name: "Odd", avatar: "skull" })).status, 400);
  mkdirSync(join(directory, "agents", "notes"));
  assert.equal((await create({ name: "Notes" })).status, 409);

  rmSync(join(directory, "agents", "ete-reader"), { recursive: true });
  await app.config.reload();
  assert.equal(app.config.agents.has("ete-reader"), false);
  assert.equal((await create({ name: "Ete Reader" })).status, 409);
});

test("routines are listed for every agent", async (t) => {
  const directory = createDataDirectory(t, { agents: { coder: {} } });
  const { app } = await openTestApp(t, directory, () => ({ text: "ok" }));
  const routines =
    'news:\n  title: News\n  schedule: "0 8 * * *"\n  task: Read the news\noff:\n  title: Off\n  schedule: "0 9 * * *"\n  task: Nothing\n  model: scripted/other\n  enabled: false\n';
  await app.config.editFile("coder", "routines.yaml", () => routines, "user");
  const [news, off] = describeState(app).agents[0]!.routines;
  assert.deepEqual(
    [news?.task, news?.model, news?.enabled, typeof news?.nextRun],
    ["Read the news", null, true, "number"],
  );
  assert.deepEqual([off?.model, off?.enabled, off?.nextRun], ["scripted/other", false, null]);
});

test("a new agent starts with files and web tools, and searches only with a key", async (t) => {
  const directory = createDataDirectory(t, {
    agents: { ritma: {} },
    config: { web_search: { backend: "tavily", api_key_env: "TAVILY_API_KEY" } },
    secrets: { APP_PASSWORD: "demo" },
  });
  const { app } = await openTestApp(t, directory, () => ({ text: "ok" }));
  const { call } = await openSignedInServer(t, app, "demo");
  const toolsAfterCreating = async (agent: { name: string; tools?: string[] }) => {
    const { body } = await call("POST", "/api/agents", { model: SCRIPTED_MODEL, ...agent });
    return app.config.agents.get(JSON.parse(body).id)?.tools;
  };
  assert.deepEqual(await toolsAfterCreating({ name: "Offline" }), ["files", "web_fetch"]);
  app.secrets.set("TAVILY_API_KEY", "key");
  assert.deepEqual(describeState(app).newAgentTools, ["files", "web_fetch", "web_search"]);
  assert.deepEqual(await toolsAfterCreating({ name: "Searcher" }), ["files", "web_fetch", "web_search"]);
  assert.deepEqual(await toolsAfterCreating({ name: "Bare", tools: [] }), []);
});
