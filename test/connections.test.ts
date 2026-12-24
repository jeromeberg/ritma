import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createServer } from "../src/server/http/server.ts";
import { sendMessage } from "../src/server/threads/control.ts";
import { chatOf, createDataDirectory, openTestApp, textsOf, until, writeFiles } from "./support/app.ts";
import { startEndpoint } from "./support/endpoint.ts";

const SECRETS = "# mine\nAPP_PASSWORD=demo\nNOTES='Bearer a b'\nCONNECTOR_NOTES__A=abc\n";

test("providers are set up in the interface, and keys never come back", async (t) => {
  const endpoint = await startEndpoint(t, () => ({ text: "Bonjour" }));
  const directory = createDataDirectory(t, { agents: { coder: { model: "local/small" } } });
  writeFiles(directory, {
    "config.yaml":
      'timezone: Europe/Paris # home\nconnectors: { notes: { name: Notes, server: { type: http, url: "http://127.0.0.1:1", headers: { A: CONNECTOR_NOTES__A } } } }\n',
    "secrets.env": SECRETS,
  });
  const { app } = await openTestApp(t, directory, () => ({}));
  const server = await createServer(app);
  t.after(() => server.close());
  const headers: Record<string, string> = { host: "localhost", origin: "http://localhost" };
  const answers: string[] = [];
  const call = async (method: "GET" | "PUT" | "POST" | "DELETE", url: string, payload?: object) => {
    const response = await server.inject({ method, url, headers, ...(payload ? { payload } : {}) });
    answers.push(response.body);
    return { status: response.statusCode, body: response.json(), cookie: response.headers["set-cookie"] };
  };
  const file = (name: string) => readFileSync(join(directory, name), "utf8");

  assert.equal((await call("PUT", "/api/connections/anthropic/key", { key: "sk-stolen" })).status, 401);
  headers.cookie = String((await call("POST", "/api/login", { password: "demo" })).cookie).split(";")[0]!;

  const anthropic = await call("PUT", "/api/connections/anthropic/key", { key: " sk-first#1 " });
  assert.deepEqual([anthropic.body.anthropic.connected, anthropic.body.anthropic.hasKey], [true, true]);
  assert.ok(anthropic.body.anthropic.models.every((name: string) => name.startsWith("anthropic/")));
  assert.equal(app.secrets.get("ANTHROPIC_API_KEY"), "sk-first#1");
  await call("PUT", "/api/connections/anthropic/key", { key: "sk-second" });
  assert.equal(app.secrets.get("ANTHROPIC_API_KEY"), "sk-second");
  assert.ok(file("secrets.env").startsWith(SECRETS));
  assert.equal(statSync(join(directory, "secrets.env")).mode & 0o777, 0o600);
  assert.match(file("config.yaml"), /# home/);

  assert.equal(anthropic.body.anthropic.usesSubscription, false);
  assert.equal(
    (await call("PUT", "/api/connections/anthropic/key", { key: "sk-ant-oat01-secret" })).body.anthropic
      .usesSubscription,
    true,
  );

  for (const key of ["", "two words", "a'b", "a\nAPP_PASSWORD=x"])
    assert.equal((await call("PUT", "/api/connections/anthropic/key", { key })).status, 400);
  assert.equal((await call("PUT", "/api/connections/unknown/key", { key: "sk" })).status, 409);

  const { base_url: url } = endpoint.provider;
  assert.equal(
    (await call("POST", "/api/connections/endpoints", { id: "openai", url, models: ["small"] })).status,
    409,
  );
  assert.equal(
    (await call("POST", "/api/connections/endpoints", { id: "local", url, models: ["small"], key: "sk-local" })).status,
    200,
  );
  const chat = chatOf(app, "coder");
  await sendMessage(app, chat.id, "hello");
  await until("it answers", async () => (await textsOf(app, chat.id)).includes("Bonjour"));
  assert.equal(endpoint.requests[0]?.authorization, "Bearer sk-local");

  await call("PUT", "/api/connections/openai/key", { key: "sk-openai" });
  assert.equal((await call("POST", "/api/connections/chatgpt")).body.openai.usesChatGPT, true);
  assert.equal(app.secrets.get("OPENAI_API_KEY"), undefined);
  assert.equal((await call("DELETE", "/api/connections/openai")).body.openai.connected, false);

  const search = "web_search: { backend: tavily, api_key_env: CONNECTOR_NOTES__A }\n";
  const base = (await call("GET", "/api/config")).body.text;
  assert.equal((await call("PUT", "/api/config", { base, text: `${base}limits: 3\n` })).status, 409);
  assert.equal(
    (
      await call("PUT", "/api/config", {
        base,
        text: `${base}web_search: { backend: tavily, api_key_env: APP_PASSWORD }\n`,
      })
    ).status,
    409,
  );
  assert.equal((await call("PUT", "/api/config", { base: "old", text: base })).status, 409);
  assert.equal((await call("PUT", "/api/config", { base, text: base + search })).status, 200);
  await call("DELETE", "/api/connections/tavily");
  assert.equal(app.config.global.web_search, undefined);
  assert.equal(app.secrets.get("CONNECTOR_NOTES__A"), "abc");

  await call("DELETE", "/api/connections/anthropic");
  assert.equal(app.secrets.get("ANTHROPIC_API_KEY"), undefined);
  assert.equal(app.secrets.get("NOTES"), "Bearer a b");
  await call("GET", "/api/connections");
  assert.doesNotMatch(answers.join("\n") + file("config.yaml"), /sk-(first|second|ant-oat01|local|openai)/);
});
