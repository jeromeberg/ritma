import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import type { ToolLists } from "../src/shared/mcpServers.ts";
import type { AppState } from "../src/shared/types.ts";
import { describeState } from "../src/server/http/state.ts";
import { withoutSecrets } from "../src/server/mcp/failure.ts";
import { createDataDirectory, openTestApp, type TestSetup, until, writeFiles } from "./support/app.ts";
import { startChangingServer, startSseServer } from "./support/changingMcpServer.ts";
import { startMcpServer } from "./support/mcpServer.ts";
import { startOAuthMcpServer } from "./support/oauthMcpServer.ts";
import { openSignedInServer } from "./support/server.ts";

const remote = (url: string, type = "http") => ({ server: { type, url } });
const CODER = "/api/agents/coder/connectors";
const TOOLS = "/api/agents/coder/server-tools";

async function openWithConnectors(t: TestContext, setup: Partial<TestSetup> = {}) {
  const directory = createDataDirectory(t, {
    agents: { coder: {} },
    ...setup,
    secrets: { APP_PASSWORD: "demo", ...setup.secrets },
  });
  const { app } = await openTestApp(t, directory, () => ({}));
  const { call, server } = await openSignedInServer(t, app, "demo");
  const status = (agentId = "coder", name?: string) =>
    app.servers.statuses(agentId).find((each) => name === undefined || each.name === name);
  const reaches = (wanted: string, agentId = "coder") =>
    until(`the server is ${wanted}`, () => status(agentId)?.status === wanted);
  const file = (path: string) => readFileSync(join(directory, path), "utf8");
  return { app, directory, call, server, status, reaches, file };
}

test("connectors are added, used by agents and removed in the interface, and comments stay", async (t) => {
  const mail = await startMcpServer(t, async (text) => text);
  const { app, directory, call, reaches, status, file } = await openWithConnectors(t);
  writeFiles(directory, { "agents/coder/agent.yaml": "name: Coder # mine\nmodel: scripted/test\nconnectors:\n" });
  await app.config.reload();

  const settings = { name: "Mail", server: { type: "http", url: mail.url, headers: {} } };
  assert.equal((await call("PUT", "/api/connectors/mail", { settings })).status, 200);
  assert.equal(app.servers.statuses("coder").length, 0);
  assert.equal((await call("PUT", `${CODER}/mail/enabled`, { enabled: true })).status, 200);
  await reaches("connected");
  assert.deepEqual(status(), { name: "mail", isShared: false, status: "connected", detail: "", toolCount: 1 });
  assert.ok(app.runtime.toolIn("agent:coder:chat", "mcp__mail__send"));

  const tools = JSON.parse((await call("GET", TOOLS)).body) as ToolLists;
  assert.deepEqual(tools, {
    mail: [{ name: "mcp__mail__send", title: "send", description: "Send a message", readOnly: false }],
  });

  const bad = (server: object) => call("PUT", "/api/connectors/bad", { settings: { name: "Bad", server } });
  assert.equal((await bad({ type: "http", url: "file:///etc/passwd" })).status, 400);
  assert.equal((await bad({ type: "http", url: mail.url, headers: { A: "APP_PASSWORD" } })).status, 400);
  assert.equal((await call("PUT", "/api/connectors/No..pe", { settings })).status, 400);
  assert.equal((await call("PUT", `${CODER}/none/enabled`, { enabled: true })).status, 409);
  assert.equal((await call("DELETE", "/api/connectors/mail")).status, 200);
  assert.equal((await call("DELETE", "/api/connectors/mail")).status, 409);
  assert.equal(app.servers.statuses("coder").length, 0);
  assert.equal(app.runtime.toolIn("agent:coder:chat", "mcp__mail__send"), undefined);
  assert.match(file("agents/coder/agent.yaml"), /# mine/);
  assert.deepEqual(app.config.agents.get("coder")!.connectors, []);
  assert.deepEqual(app.config.problems, []);
});

test("turning a connector off everywhere keeps the choice of each agent", async (t) => {
  const mail = await startMcpServer(t, async (text) => text);
  const { app, call, reaches } = await openWithConnectors(t, {
    agents: { coder: { connectors: ["mail"] } },
    connectors: { mail: remote(mail.url) },
  });
  await reaches("connected");
  assert.equal((await call("PUT", "/api/connectors/mail/enabled", { enabled: false })).status, 200);
  assert.deepEqual(app.servers.statuses("coder"), []);
  assert.equal(app.runtime.toolIn("agent:coder:chat", "mcp__mail__send"), undefined);
  const state = describeState(app);
  assert.deepEqual([state.connectors[0]!.enabled, state.agents[0]!.connectors], [false, ["mail"]]);
  assert.equal((await call("PUT", "/api/connectors/mail/enabled", { enabled: true })).status, 200);
  await reaches("connected");
  assert.equal(app.config.global.connectors.mail!.enabled, true);
});

test("tools follow the server when its list changes", async (t) => {
  const changing = await startChangingServer(t);
  const { app, reaches } = await openWithConnectors(t, {
    agents: { coder: { connectors: ["live"] } },
    connectors: { live: remote(changing.url) },
  });
  await reaches("connected");
  changing.addTool("second");
  await until("the new tool is offered", () => app.runtime.toolIn("agent:coder:chat", "mcp__live__second"));
  assert.equal(app.runtime.toolIn("agent:coder:chat", "mcp__live__second")?.effect, "outside");
});

test("an older server with SSE works", async (t) => {
  const { url } = await startSseServer(t);
  const { app, reaches } = await openWithConnectors(t, {
    agents: { coder: { connectors: ["old"] } },
    connectors: { old: remote(url, "sse") },
  });
  await reaches("connected");
  assert.ok(app.runtime.toolIn("agent:coder:chat", "mcp__old__first"));
});

test("a local server that fails shows why, without its credentials", async (t) => {
  const broken = {
    server: {
      type: "local",
      command: "sh",
      args: ["-c", 'echo "cannot start with $TOKEN" >&2; exit 3'],
      env: { TOKEN: "CONNECTOR_BROKEN__TOKEN" },
    },
  };
  const { reaches, status } = await openWithConnectors(t, {
    agents: { coder: { connectors: ["broken"] } },
    connectors: { broken },
    secrets: { CONNECTOR_BROKEN__TOKEN: "very-private" },
  });
  await reaches("failed");
  assert.match(status()!.detail, /cannot start with \[hidden\]/);
  assert.equal(withoutSecrets("Bearer abcdef / abcdef", ["Bearer abcdef"]), "[hidden] / [hidden]");
});

test("the whole sign-in works, refreshes, and never shows a token", async (t) => {
  const service = await startOAuthMcpServer(t);
  const { app, directory, call, server, status, reaches, file } = await openWithConnectors(t, {
    agents: { coder: { connectors: ["private"] }, other: { connectors: ["private"] } },
    connectors: { private: remote(service.url) },
  });
  await reaches("needs_sign_in");
  assert.equal(service.registrations.length, 0);

  const start = async () =>
    service.approve((JSON.parse((await call("POST", `${CODER}/private/sign-in`)).body) as { url: string }).url);
  const finish = (url: string) => server.inject({ method: "GET", url, headers: { host: "localhost" } });
  const { callback, code, state } = await start();
  assert.deepEqual(service.registrations, [["http://localhost/api/mcp/callback"]]);
  assert.equal((await finish(`/api/mcp/callback?code=${code}&state=forged`)).statusCode, 400);
  assert.equal(
    (await server.inject({ method: "HEAD", url: callback, headers: { host: "localhost" } })).statusCode,
    404,
  );
  const done = await finish(callback);
  assert.equal(done.statusCode, 200);
  await reaches("connected");
  assert.equal((await finish(callback)).statusCode, 400);
  assert.equal(status("other")?.status, "needs_sign_in");
  assert.deepEqual((JSON.parse((await call("GET", TOOLS)).body) as ToolLists).private, [
    { name: "mcp__private__whoami", title: "Who am I", description: "Name the user", readOnly: true },
  ]);

  const saved = join(directory, "state/mcp-sign-ins.json");
  assert.equal(statSync(saved).mode & 0o777, 0o600);
  service.expireAccess();
  await call("POST", `${CODER}/private/reconnect`);
  await reaches("connected");
  assert.equal(service.issued.length, 4);

  const shown = [
    done.body,
    state,
    JSON.stringify(describeState(app) satisfies AppState),
    (await call("GET", TOOLS)).body,
    file("agents/coder/agent.yaml"),
  ].join("\n");
  for (const token of service.issued) assert.ok(!shown.includes(token));

  service.revokeAll();
  await call("POST", `${CODER}/private/reconnect`);
  await reaches("needs_sign_in");
  await finish((await start()).callback);
  await reaches("connected");
  await call("POST", `${CODER}/private/sign-out`);
  await reaches("needs_sign_in");
  assert.equal(readFileSync(saved, "utf8"), "{}");
});

test("a changed address does not receive the tokens of the old one", async (t) => {
  const first = await startOAuthMcpServer(t);
  const second = await startMcpServer(t, async (text) => text);
  const { call, server, reaches, status } = await openWithConnectors(t, {
    agents: { coder: { connectors: ["private"] } },
    connectors: { private: remote(first.url) },
  });
  await reaches("needs_sign_in");
  const { url } = JSON.parse((await call("POST", `${CODER}/private/sign-in`)).body) as { url: string };
  await server.inject({ method: "GET", url: first.approve(url).callback, headers: { host: "localhost" } });
  await reaches("connected");
  await call("PUT", "/api/connectors/private", {
    settings: { name: "Private", server: { type: "http", url: second.url, headers: {} } },
  });
  await until("it uses the new address", () => status()?.status === "connected" && second.authorizations.size > 0);
  assert.deepEqual([...second.authorizations], [undefined]);
});

test("a refused Authorization header is a failure, not a sign-in", async (t) => {
  const { url } = await startOAuthMcpServer(t);
  const connectors = {
    private: { server: { type: "http", url, headers: { Authorization: "CONNECTOR_PRIVATE__AUTHORIZATION" } } },
  };
  const { reaches } = await openWithConnectors(t, {
    agents: { coder: { connectors: ["private"] } },
    connectors,
    secrets: { CONNECTOR_PRIVATE__AUTHORIZATION: "Bearer wrong" },
  });
  await reaches("failed");
});
