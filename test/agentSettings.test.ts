import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createDataDirectory, openTestApp, writeFiles } from "./support/app.ts";
import { openSignedInServer } from "./support/server.ts";

const AGENT = `# mine
name: Coder
model: scripted/test # the usual
tools: [shell, files]
permissions:
  shell: ask # careful
  files: allow
`;

test("settings are changed in place, one part at a time", async (t) => {
  const directory = createDataDirectory(t, {
    agents: { coder: { memory: "- first" } },
    secrets: { APP_PASSWORD: "demo" },
    config: { limits: { memory_characters: 40 } },
  });
  writeFiles(directory, { "agents/coder/agent.yaml": AGENT });
  const { app } = await openTestApp(t, directory, () => ({ text: "ok" }));
  const { call } = await openSignedInServer(t, app, "demo");
  const patch = (changes: object, agent = "coder") => call("PATCH", `/api/agents/${agent}/settings`, changes);

  const changed = await patch({
    color: "teal",
    tools: ["shell"],
    permissions: { shell: "deny" },
    budget: { turns_per_run: 5, cost_per_thread: 1, cost_per_month: 3 },
  });
  assert.equal(changed.status, 200, changed.body);
  assert.deepEqual(JSON.parse((await call("GET", "/api/agents/coder/settings")).body), JSON.parse(changed.body));
  const text = readFileSync(join(directory, "agents/coder/agent.yaml"), "utf8");
  assert.match(
    text,
    /^# mine\n[^]*# the usual\ntools: \[ ?shell ?\]\npermissions:\n {2}shell: deny # careful\n[^]*color: teal/,
  );
  assert.doesNotMatch(text, /files/);
  assert.equal((await patch({ color: "url(x)" })).status, 409);
  assert.equal((await patch({ prompt: "x" })).status, 400);
  assert.equal((await patch({ color: "teal" }, "nobody")).status, 409);

  assert.equal((await call("POST", "/api/agents/coder/memory", { text: "likes\ntea" })).status, 200);
  assert.equal(app.config.agents.get("coder")?.memory, "- first\n- likes tea\n");
  assert.equal((await call("POST", "/api/agents/coder/memory", { text: "x".repeat(40) })).status, 409);
});

test("an agent file from before avatars still loads, and can be given one", async (t) => {
  const directory = createDataDirectory(t, { agents: { coder: {} }, secrets: { APP_PASSWORD: "demo" } });
  writeFiles(directory, { "agents/coder/agent.yaml": `${AGENT}icon: robot\n` });
  const { app } = await openTestApp(t, directory, () => ({ text: "ok" }));
  const { call } = await openSignedInServer(t, app, "demo");
  assert.deepEqual(app.config.problems, []);
  assert.equal(app.config.agents.get("coder")?.avatar, "bob");
  const patch = (changes: object) => call("PATCH", "/api/agents/coder/settings", changes);
  assert.equal(JSON.parse((await patch({ avatar: "curls" })).body).avatar, "curls");
  assert.equal((await patch({ avatar: "skull" })).status, 409);
});

test("general options and endpoint models are changed in config.yaml", async (t) => {
  const directory = createDataDirectory(t, { agents: { coder: {} }, secrets: { APP_PASSWORD: "demo" } });
  const { app } = await openTestApp(t, directory, () => ({ text: "ok" }));
  const { call } = await openSignedInServer(t, app, "demo");
  const options = JSON.parse((await call("GET", "/api/config/options")).body);
  assert.equal(options.timezone, "Europe/Paris");
  const changed = await call("PATCH", "/api/config/options", {
    timezone: "UTC",
    limits: { ...options.limits, running_threads: 5 },
  });
  assert.deepEqual(
    [app.config.global.timezone, app.config.global.limits.running_threads, changed.status],
    ["UTC", 5, 200],
  );
  assert.equal((await call("PATCH", "/api/config/options", { timezone: "Mars" })).status, 409);
  assert.equal((await call("PATCH", "/api/config/options", { providers: {} })).status, 400);

  await call("POST", "/api/connections/endpoints", { id: "local", url: "http://127.0.0.1:1/v1", models: ["a"] });
  const models = [
    { id: "b", context_window: 1000, max_tokens: 100, reasoning: false, images: true, price: { input: 1, output: 2 } },
  ];
  const saved = JSON.parse((await call("PUT", "/api/connections/local/models", { models })).body);
  assert.deepEqual(saved.endpoints[0].settings, models);
  assert.equal((await call("PUT", "/api/connections/none/models", { models })).status, 409);
});
