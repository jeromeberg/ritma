import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { modelChoices } from "../src/client/models/modelChoices.ts";
import { describeState } from "../src/server/http/state.ts";
import { collectProblems } from "../src/server/problems.ts";
import { SCRIPTED_MODEL } from "../src/server/runtime/scripted.ts";
import { sendMessage } from "../src/server/threads/control.ts";
import { chatOf, createDataDirectory, openTestApp, textsOf, until } from "./support/app.ts";
import { startEndpoint } from "./support/endpoint.ts";
import { openSignedInServer } from "./support/server.ts";

const NO_MODEL = { model: undefined };

test("agents without a model use the default model, and Ritma's model without one", async (t) => {
  const endpoint = await startEndpoint(t, () => ({ text: "from the endpoint" }));
  const directory = createDataDirectory(t, {
    agents: { ritma: {}, coder: NO_MODEL },
    config: { providers: { compatible: { local: endpoint.provider } } },
    secrets: { APP_PASSWORD: "demo" },
  });
  const { app } = await openTestApp(t, directory, () => ({ text: "from Ritma's model" }));
  const { call } = await openSignedInServer(t, app, "demo");
  const setDefault = (model: string | null) => call("PATCH", "/api/config/options", { default_model: model });
  const shownModels = () => describeState(app).agents.map(({ id, model }) => [id, model]);
  const answers = (text: string) =>
    until(`the answer is ${text}`, async () => (await textsOf(app, chatOf(app, "coder").id)).at(-1) === text);

  assert.deepEqual(shownModels(), [
    ["ritma", SCRIPTED_MODEL],
    ["coder", SCRIPTED_MODEL],
  ]);
  await sendMessage(app, chatOf(app, "coder").id, "one");
  await answers("from Ritma's model");

  assert.equal(JSON.parse((await setDefault("local/small")).body).default_model, "local/small");
  assert.deepEqual(shownModels(), [
    ["ritma", SCRIPTED_MODEL],
    ["coder", "local/small"],
  ]);
  await sendMessage(app, chatOf(app, "coder").id, "two");
  await answers("from the endpoint");

  assert.equal((await setDefault("nonsense")).status, 409);
  await setDefault("local/missing");
  assert.ok(
    collectProblems(app).some(({ message }) => message === "The default model local/missing is not available."),
  );
  assert.equal(JSON.parse((await setDefault(null)).body).default_model, null);
  assert.doesNotMatch(readFileSync(join(directory, "config.yaml"), "utf8"), /default_model/);
  assert.deepEqual(collectProblems(app), []);
});

test("an agent can be put back on the default model, and a missing default is reported", async (t) => {
  const directory = createDataDirectory(t, { agents: { coder: {} }, secrets: { APP_PASSWORD: "demo" } });
  const { app } = await openTestApp(t, directory, () => ({ text: "ok" }));
  const { call } = await openSignedInServer(t, app, "demo");
  assert.deepEqual([describeState(app).defaultModel, collectProblems(app)], [null, []]);

  const changed = await call("PATCH", "/api/agents/coder/settings", { model: null });
  assert.equal(JSON.parse(changed.body).model, null);
  assert.doesNotMatch(readFileSync(join(directory, "agents/coder/agent.yaml"), "utf8"), /model/);
  assert.match(collectProblems(app)[0]?.message ?? "", /none is set/);

  const created = await call("POST", "/api/agents", { name: "Reader" });
  assert.equal(created.status, 200, created.body);
  assert.equal(app.config.agents.get("reader")?.model, undefined);
});

test("a new data directory sets the default model once, in config.yaml", async (t) => {
  const directory = join(createDataDirectory(t, { agents: {} }), "new");
  const { app } = await openTestApp(t, directory, () => ({ text: "ok" }));
  assert.ok(existsSync(join(directory, "agents/ritma/agent.yaml")));
  assert.equal(app.config.agents.get("ritma")?.model, undefined);
  assert.equal(describeState(app).agents[0]?.model, app.config.global.default_model);
});

test("models are found by provider and name, and a missing one stays visible", () => {
  const providers = [
    { provider: "Anthropic", models: ["anthropic/claude-opus-5-6", "anthropic/claude-haiku-5-5"] },
    { provider: "ollama", models: ["ollama/qwen3.5:4b"] },
  ];
  const labels = (query: string, value: string | null = null) =>
    modelChoices(query, { value, fallback: { label: "Default model" }, providers }).flatMap(({ items }) =>
      items.map(({ label }) => label),
    );
  assert.deepEqual(labels(""), ["Default model", "claude-opus-5-6", "claude-haiku-5-5", "qwen3.5:4b"]);
  assert.deepEqual(labels("anthropic HAIKU"), ["claude-haiku-5-5"]);
  assert.deepEqual(labels("default"), ["Default model"]);
  assert.deepEqual(labels("nothing like it"), []);
  assert.deepEqual(labels("gone", "openai/gone"), ["openai/gone"]);
});
