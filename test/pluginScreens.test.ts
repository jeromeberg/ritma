import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import type { BundledPlugin } from "../src/shared/plugins.ts";
import { describeState } from "../src/server/http/state.ts";
import { requiredSecrets } from "../src/server/requiredSecrets.ts";
import {
  chatOf,
  createDataDirectory,
  lastMessage,
  openTestApp,
  pluginFiles,
  type TestSetup,
  textsOf,
  until,
  writeFiles,
} from "./support/app.ts";
import { sendMessage } from "../src/server/threads/control.ts";
import { removePlugins, samplePlugin, VIEW } from "./support/samplePlugin.ts";
import { openSignedInServer } from "./support/server.ts";

const POLICY =
  "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; webrtc 'block'; frame-ancestors 'self'";

async function openScreens(t: TestContext, setup: Partial<TestSetup> = {}, options = {}) {
  const directory = createDataDirectory(t, {
    agents: { coder: {} },
    ...setup,
    secrets: { APP_PASSWORD: "demo", ...setup.secrets },
  });
  const { app, close } = await openTestApp(
    t,
    directory,
    (request) =>
      lastMessage(request).role === "toolResult"
        ? { text: `got: ${lastMessage(request).text}` }
        : { calls: [{ name: "read_skill", arguments: { id: "sheet" } }] },
    options,
  );
  t.after(async () => {
    await close();
    removePlugins(app.containers.instance, Object.keys(setup.plugins ?? {}));
  });
  return { app, directory, ...(await openSignedInServer(t, app, "demo")) };
}

test("a screen is served in a sandbox, also when something is wrong", async (t) => {
  const { app, server, cookie, call } = await openScreens(t, {
    plugins: { sheet: { page: true, files: { "view.html": VIEW } }, off: {} },
    config: { disabled_plugins: ["off"] },
  });
  const get = (url: string, headers = {}) =>
    server.inject({ method: "GET", url, headers: { host: "localhost", cookie, ...headers } });
  const isSandboxed = ({ headers }: Awaited<ReturnType<typeof get>>) => {
    assert.equal(headers["content-security-policy"], POLICY);
    assert.equal(headers["connection-allowlist"], "()");
    assert.equal(headers["x-dns-prefetch-control"], "off");
    assert.equal(headers["x-content-type-options"], "nosniff");
  };
  const view = await get("/api/plugins/sheet/view");
  isSandboxed(view);
  assert.deepEqual(
    [view.statusCode, view.body, view.headers["content-type"], view.headers["cache-control"]],
    [200, VIEW, "text/html; charset=utf-8", "private, no-cache"],
  );
  const again = await get("/api/plugins/sheet/view", { "if-none-match": view.headers.etag });
  assert.equal(again.statusCode, 304);
  isSandboxed(again);
  for (const [url, status] of [
    ["/api/plugins/off/view", 404],
    ["/api/plugins/none/view", 404],
    ["/api/plugins/No%2F../view", 400],
    ["/api/plugin-drafts/none/view", 404],
  ] as const) {
    const answer = await get(url);
    assert.equal(answer.statusCode, status, url);
    isSandboxed(answer);
  }
  const signedOut = await get("/api/plugins/sheet/view", { cookie: "" });
  assert.equal(signedOut.statusCode, 401);
  isSandboxed(signedOut);
  const other = await server.inject({
    method: "POST",
    url: "/api/plugins/sheet/tools/read",
    headers: { host: "localhost", origin: "null", cookie },
    payload: {},
  });
  assert.equal(other.statusCode, 403);
  await call("PUT", "/api/plugins/sheet/enabled", { enabled: false });
  assert.equal((await get("/api/plugins/sheet/view")).statusCode, 404);
  assert.equal(describeState(app).plugins.find(({ id }) => id === "sheet")!.connection, null);
});

test("a screen calls only the tools of its own plugin that are meant for it", async (t) => {
  const { app, call } = await openScreens(t, {
    plugins: { sheet: samplePlugin({ files: { "view.html": VIEW } }) },
    agents: { coder: { plugins: ["sheet"] } },
  });
  await app.servers.ready();
  const use = (tool: string, args = {}) => call("POST", `/api/plugins/sheet/tools/${tool}`, { arguments: args });
  assert.deepEqual(JSON.parse((await use("screen_only")).body), {
    content: [{ type: "text", text: "for the screen" }],
  });
  assert.equal((await use("run", { command: "echo hi" })).status, 200);
  assert.match((await use("agent_only")).body, /not for the screen/);
  for (const tool of ["agent_only", "missing", "mcp__sheet__read", "shell", "..%2F..%2Fsheet"])
    assert.equal((await use(tool)).status, 409, tool);
  assert.equal(JSON.parse((await use("fail")).body).isError, true);
  assert.equal(app.runtime.toolIn("agent:coder:chat", "mcp__sheet__screen_only"), undefined);
  assert.ok(app.runtime.toolIn("agent:coder:chat", "mcp__sheet__agent_only"));
  const { tools, files } = JSON.parse((await call("GET", "/api/plugins/sheet")).body) as {
    tools: { name: string }[];
    files: string[];
  };
  assert.ok(!tools.some(({ name }) => name === "mcp__sheet__screen_only"));
  assert.deepEqual(files, ["plugin.yaml", "server/index.mjs", "view.html"]);
  assert.equal((await call("PUT", "/api/plugins/sheet", { manifest: { name: "Edited" } })).status, 404);
});

test("skills of enabled plugins are read like the agent's own", async (t) => {
  const plugins = { sheet: { files: { "skill.md": "---\ndescription: Work with tables\n---\nUse one table." } } };
  const { app, directory } = await openScreens(t, { plugins, agents: { coder: { plugins: ["sheet"] }, other: {} } });
  const ask = async (agentId: string, answer: string) => {
    await sendMessage(app, chatOf(app, agentId).id, "read");
    await until(`${agentId} reads ${answer}`, async () =>
      (await textsOf(app, chatOf(app, agentId).id)).some((text) => text.startsWith("got:") && text.includes(answer)),
    );
  };
  await ask("coder", "Use one table");
  await ask("other", "no skill");
  assert.deepEqual(describeState(app).agents.find(({ id }) => id === "coder")!.skills, []);
  writeFiles(directory, { "agents/coder/skills/sheet.md": "My own way" });
  await app.config.reload();
  await ask("coder", "My own way");
});

test("bundled plugins are listed, installed and updated", async (t) => {
  const bundledPluginsDirectory = mkdtempSync(join(tmpdir(), "ritma-bundled-"));
  t.after(() => rmSync(bundledPluginsDirectory, { recursive: true, force: true }));
  const bundle = (view: string) =>
    writeFiles(bundledPluginsDirectory, {
      ...pluginFiles("poll", { files: { "view.html": view } }, "poll/dist"),
      "broken/dist/plugin.yaml": "colour: red",
      "broken/dist/view.html": "<p>",
    });
  bundle("one");
  const { call, app } = await openScreens(t, {}, { bundledPluginsDirectory });
  const list = async () =>
    (JSON.parse((await call("GET", "/api/bundled-plugins")).body) as BundledPlugin[]).map(
      ({ id, isInstalled, hasUpdate }) => [id, isInstalled, hasUpdate],
    );
  await until("the unreadable one is reported", () =>
    describeState(app).problems.some(({ path, message }) => path === "Bundled plugin broken" && /colour/.test(message)),
  );
  assert.deepEqual(await list(), [["poll", false, false]]);
  assert.equal((await call("POST", "/api/bundled-plugins/poll")).status, 200);
  assert.deepEqual(await list(), [["poll", true, false]]);
  bundle("second");
  assert.deepEqual(await list(), [["poll", true, true]]);
  assert.equal((await call("POST", "/api/bundled-plugins/poll")).status, 200);
  assert.deepEqual(await list(), [["poll", true, false]]);
  assert.equal((await call("POST", "/api/bundled-plugins/broken")).status, 409);
  assert.equal(app.config.plugins.get("poll")!.files.length, 2);
  writeFiles(bundledPluginsDirectory, {
    "broken/dist/plugin.yaml": "name: Repaired\nversion: 1.0.0\nauthor: Me\npage: true",
  });
  assert.deepEqual(
    (await list()).map(([id]) => id),
    ["broken", "poll"],
  );
  assert.deepEqual(describeState(app).problems, []);
});

test("a description and its pictures are served, and nothing else", async (t) => {
  const bundledPluginsDirectory = mkdtempSync(join(tmpdir(), "ritma-bundled-"));
  t.after(() => rmSync(bundledPluginsDirectory, { recursive: true, force: true }));
  const files = {
    "README.md": "# Poll\n![A chart](images/a%20chart.png)",
    "images/a chart.png": "<script>alert(1)</script>",
  };
  writeFiles(bundledPluginsDirectory, pluginFiles("poll", { website: "https://example.com", files }, "poll/dist"));
  const { call, server, cookie } = await openScreens(
    t,
    { plugins: { sheet: { files } }, config: { disabled_plugins: ["sheet"] } },
    { bundledPluginsDirectory },
  );
  const get = (url: string, headers = {}) =>
    server.inject({ method: "GET", url, headers: { host: "localhost", cookie, ...headers } });
  for (const base of ["/api/plugins/sheet", "/api/bundled-plugins/poll"]) {
    const { readme, files: names } = JSON.parse((await call("GET", base)).body);
    assert.deepEqual([readme, names.includes("images/a chart.png")], [files["README.md"], true]);
    const picture = await get(`${base}/images/a%20chart.png`);
    assert.deepEqual(
      [picture.statusCode, picture.headers["content-type"], picture.headers["x-content-type-options"]],
      [200, "image/png", "nosniff"],
    );
    assert.match(String(picture.headers["content-security-policy"]), /^sandbox; default-src 'none'/);
    for (const path of ["other.png", "..%2Fplugin.yaml", "..%2F..%2F..%2Fsecrets.env", "%2e%2e/view.html"])
      assert.equal((await get(`${base}/images/${path}`)).statusCode, 404, path);
    assert.equal((await get(`${base}/images/a%20chart.png`, { cookie: "" })).statusCode, 401);
  }
  const [poll] = JSON.parse((await call("GET", "/api/bundled-plugins")).body) as BundledPlugin[];
  assert.deepEqual([poll!.version, poll!.author, poll!.website], ["1.0.0", "Test", "https://example.com"]);
});

test("keys are asked for only when a plugin or connector is in use", async (t) => {
  const withKey = (id: string, extra = {}) => ({
    server: { type: "http", url: "http://127.0.0.1:1", headers: { A: `CONNECTOR_${id}__A` } },
    ...extra,
  });
  const connectors = { used: withKey("USED"), unused: withKey("UNUSED"), off: withKey("OFF", { enabled: false }) };
  const plugins = { screen: { server: { type: "local", command: "node", env: { A: "PLUGIN_SCREEN__A" } } } };
  const { app } = await openScreens(t, {
    plugins,
    connectors,
    agents: { coder: { plugins: ["gone"], connectors: ["used", "off", "lost"] } },
  });
  const inUse = requiredSecrets(app)
    .filter((secret) => secret.inUse)
    .map(({ name }) => name);
  assert.deepEqual(inUse.sort(), ["CONNECTOR_USED__A", "PLUGIN_SCREEN__A"]);
  const { agents, problems } = describeState(app);
  assert.deepEqual([agents[0]!.plugins, agents[0]!.connectors], [["gone"], ["used", "off", "lost"]]);
  for (const text of ["The plugin gone is not installed.", "The connector lost does not exist."])
    assert.ok(
      problems.some(({ message }) => message === text),
      text,
    );
});
