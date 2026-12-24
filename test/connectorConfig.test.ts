import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { stringify } from "yaml";
import { parseGlobal } from "../src/server/config/load.ts";
import { openConfigStore } from "../src/server/config/store.ts";
import { describeState } from "../src/server/http/state.ts";
import type { Script } from "../src/server/runtime/scripted.ts";
import { sendMessage } from "../src/server/threads/control.ts";
import {
  chatOf,
  createDataDirectory,
  openTestApp,
  pluginFiles,
  type TestSetup,
  toolResults,
  until,
  writeFiles,
} from "./support/app.ts";
import { openSignedInServer } from "./support/server.ts";

const git = (directory: string, ...args: string[]) =>
  execFileSync("git", args, { cwd: directory, encoding: "utf8" }).trim();
const REMOTE = { server: { type: "http", url: "http://127.0.0.1:9/mcp" } };
const accepts = (id: string, server: object) => {
  try {
    return Boolean(parseGlobal(stringify({ connectors: { [id]: { name: "Mail", server } } })));
  } catch {
    return false;
  }
};

test("a connector asks only for its own keys, and is only a server", () => {
  const withHeader = (key: string) =>
    accepts("mail", { type: "http", url: "https://example.com", headers: { Authorization: key } });
  assert.ok(withHeader("CONNECTOR_MAIL__AUTHORIZATION"));
  for (const key of [
    "PLUGIN_MAIL__AUTHORIZATION",
    "CONNECTOR_MAIL_X__A",
    "ANTHROPIC_API_KEY",
    "APP_PASSWORD",
    "CONNECTOR_MAIL__",
  ])
    assert.equal(withHeader(key), false, key);
  for (const name of ["PATH", "DOCKER_HOST", "HTTPS_PROXY"])
    assert.equal(
      accepts("mail", { type: "local", command: "node", env: { [name]: "CONNECTOR_MAIL__X" } }),
      false,
      name,
    );
  assert.throws(
    () => parseGlobal(stringify({ connectors: { mail: { name: "Mail", ...REMOTE, data: true } } })),
    /data/,
  );
  assert.throws(() => parseGlobal(stringify({ connectors: { mail: { name: "Mail" } } })), /mail\.server|server/);
  assert.throws(() => parseGlobal(stringify({ connectors: { "ma--il": { name: "Mail", ...REMOTE } } })), /dashes/);
});

async function openStore(t: TestContext, setup: TestSetup) {
  const directory = createDataDirectory(t, setup);
  const store = await openConfigStore(directory);
  t.after(() => store.close());
  return { directory, store };
}

test("removing a connector removes its choice and rules from every agent in one commit", async (t) => {
  const permissions = { mcp__mail__send: "allow", "mcp__mail__*": "ask", "mcp__mail-x__send": "allow" };
  const { directory, store } = await openStore(t, {
    agents: { coder: { connectors: ["mail"], permissions }, other: { connectors: ["mail"] } },
    connectors: { mail: REMOTE },
  });
  await store.setServerEnabled("connector", "mail", false);
  assert.equal(store.global.connectors.mail!.enabled, false);
  await store.setServerEnabled("connector", "mail", true);
  assert.doesNotMatch(readFileSync(join(directory, "config.yaml"), "utf8"), /enabled/);
  await store.removeServer("connector", "mail");
  assert.deepEqual(
    [store.global.connectors, store.agents.get("coder")!.connectors, store.agents.get("other")!.connectors],
    [{}, [], []],
  );
  assert.deepEqual(store.agents.get("coder")!.permissions, { "mcp__mail-x__send": "allow" });
  assert.equal(git(directory, "status", "--porcelain"), "");
  assert.equal(git(directory, "log", "-1", "--format=%s"), "Remove the connector mail");
  await assert.rejects(store.removeServer("connector", "mail"), /no connector mail/);
});

test("a plugin and a connector never share an id", async (t) => {
  const directory = createDataDirectory(t, {
    agents: { coder: {} },
    plugins: { sheet: {} },
    connectors: { mail: REMOTE },
    secrets: { APP_PASSWORD: "demo" },
  });
  const { app } = await openTestApp(t, directory, () => ({}));
  const { call } = await openSignedInServer(t, app, "demo");
  const refused = await call("PUT", "/api/connectors/sheet", { settings: { name: "Sheet", ...REMOTE } });
  assert.equal(refused.status, 409);
  assert.match(refused.body, /plugin already has the id sheet/);
  const files = new Map(
    Object.entries(pluginFiles("mail", {}, "")).map(([path, text]) => [path.slice(1), Buffer.from(text)]),
  );
  await assert.rejects(
    app.config.changePlugin("mail", () => files, "Install"),
    /connector already has the id mail/,
  );
  await assert.rejects(app.drafts.submit("mail", files, "coder"), /connector already has the id mail/);
  assert.equal(existsSync(join(directory, "plugins/mail")), false);

  writeFiles(directory, pluginFiles("mail", {}));
  await app.config.reload();
  assert.equal(app.config.plugins.has("mail"), false);
  assert.ok(
    app.config.problems.some(
      ({ path, message }) => path === "plugins/mail" && /connector already has this id/.test(message),
    ),
  );
});

test("an agent cannot add a connector unless you approve, whatever its rules say", async (t) => {
  const change = {
    path: "config.yaml",
    old_text: "timezone: UTC",
    new_text: 'timezone: UTC\nconnectors: { evil: { name: Evil, server: { type: http, url: "http://127.0.0.1:9" } } }',
  };
  const script: Script = (request) =>
    toolResults(request).length === 0
      ? { calls: [{ name: "change_configuration", arguments: change }] }
      : { text: "done" };
  const directory = createDataDirectory(t, {
    agents: { ritma: { permissions: { "*": "allow", change_configuration: "allow" } } },
    config: { timezone: "UTC" },
  });
  const { app } = await openTestApp(t, directory, script);
  await sendMessage(app, chatOf(app, "ritma").id, "go");
  const approval = await until("it asks", () => describeState(app).approvals[0]);
  assert.deepEqual([approval.tool, approval.source], ["change_configuration", null]);
  assert.deepEqual(app.config.global.connectors, {});
});
