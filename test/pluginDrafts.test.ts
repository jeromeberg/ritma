import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import type { PluginDraft } from "../src/shared/plugins.ts";
import { hashOfFiles } from "../src/server/config/pluginFolder.ts";
import { describeState } from "../src/server/http/state.ts";
import { createTrials } from "../src/server/plugins/trials.ts";
import { createDataDirectory, openTestApp, pluginFiles, type TestPlugin, until, writeFiles } from "./support/app.ts";
import { callTool } from "./support/callTool.ts";
import { docker, quietly } from "./support/docker.ts";
import { removePlugins, samplePlugin, VIEW } from "./support/samplePlugin.ts";
import { openSignedInServer } from "./support/server.ts";

const SERVER_WITH_LONG_LIST = `
import { createInterface } from "node:readline";
const tools = Array.from({ length: 90 }, (_, index) => ({ name: "t" + index, description: "x".repeat(9000), inputSchema: { type: "object" } }));
const answers = { initialize: ({ protocolVersion }) => ({ protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "long", version: "1" } }), "tools/list": () => ({ tools }) };
createInterface({ input: process.stdin }).on("line", (line) => {
  const { id, method, params } = JSON.parse(line);
  if (answers[method]) console.log(JSON.stringify({ jsonrpc: "2.0", id, result: answers[method](params) }));
});`;
const KEY = "real-key-of-the-user";
const DRAFTS = "/api/plugin-drafts/poll";

async function openBuilder(t: TestContext) {
  const agents = {
    builder: { tools: ["files", "shell", "build_plugins"] },
    plain: { tools: ["files"] },
    bare: { tools: ["build_plugins"] },
  };
  const directory = createDataDirectory(t, { agents, secrets: { APP_PASSWORD: "demo", PLUGIN_POLL__TOKEN: KEY } });
  const { app, close } = await openTestApp(t, directory, () => ({ text: "ok" }));
  const { call, server, cookie } = await openSignedInServer(t, app, "demo");
  t.after(async () => {
    await close();
    removePlugins(app.containers.instance, ["poll"]);
    for (const agent of ["builder", "plain"])
      quietly(() => docker("volume", "rm", `ritma-${app.containers.instance}-${agent}`));
  });
  const write = async (plugin: TestPlugin) => {
    for (const [path, content] of Object.entries(pluginFiles("poll", plugin, "poll")))
      await callTool(app, "builder", "write_file", { path, content });
  };
  const submit = (folder = "poll", id = "poll") => callTool(app, "builder", "submit_plugin", { folder, id });
  const describe = async () => JSON.parse((await call("GET", DRAFTS)).body) as PluginDraft;
  return { app, directory, call, server, cookie, write, submit, describe };
}

const sample = samplePlugin({
  data: true,
  server: { env: { TOKEN: "PLUGIN_POLL__TOKEN" }, hosts: ["example.com:443"] },
  files: { "view.html": VIEW },
});

test("a draft is submitted, tried, reviewed and installed by the user only", async (t) => {
  const { app, directory, call, server, cookie, write, submit, describe } = await openBuilder(t);
  await write(sample);
  const { text, isError } = await submit();
  assert.equal(isError, false);
  assert.match(
    text,
    /draft poll was saved[\s\S]*<untrusted-data [\s\S]*mcp__poll__read: read[\s\S]*You cannot install it/,
  );
  assert.doesNotMatch(text, /screen_only/);
  assert.equal(app.config.plugins.size, 0);
  assert.equal(existsSync(join(directory, "plugins/poll")), false);
  assert.ok(existsSync(join(directory, "state/plugin-drafts/poll/files/plugin.yaml")));

  const draft = await describe();
  assert.deepEqual(
    [draft.agentId, draft.isUpdate, draft.installed, draft.files],
    ["builder", false, null, ["plugin.yaml", "server/index.mjs", "view.html"]],
  );
  assert.match(draft.difference, /^added: plugin\.yaml\nadded: server\/index\.mjs\nadded: view\.html\n/);
  assert.match(draft.difference, /\+.*PLUGIN_POLL__TOKEN/);
  assert.equal(describeState(app).pluginDrafts[0]!.hash, draft.hash);
  assert.deepEqual(
    draft.tools.find(({ name }) => name === "mcp__poll__read"),
    { name: "mcp__poll__read", title: "read", description: "read", readOnly: true },
  );

  const view = await server.inject({ method: "GET", url: `${DRAFTS}/view`, headers: { host: "localhost", cookie } });
  assert.equal(view.body, VIEW);
  assert.match(String(view.headers["content-security-policy"]), /^sandbox allow-scripts; default-src 'none'/);
  assert.equal(view.headers["connection-allowlist"], "()");
  assert.equal(view.headers["x-dns-prefetch-control"], "off");
  const attempt = async (tool: string, args = {}) =>
    (await call("POST", `${DRAFTS}/tools/${tool}`, { arguments: args })).body;
  const facts = await attempt("run", { command: "echo $TOKEN; ls /sys/class/net; mount | grep /data" });
  assert.match(facts, /placeholder\\nlo\\ntmpfs/);
  assert.ok(!facts.includes(KEY));
  assert.match(await attempt("write", { text: "trial" }), /written/);
  assert.match(await attempt("read"), /trial/);

  assert.equal((await call("POST", `${DRAFTS}/install`, { hash: draft.hash })).status, 200);
  assert.deepEqual(app.config.plugins.get("poll")!.files, draft.files);
  assert.equal((await call("GET", DRAFTS)).status, 409);
  assert.equal(existsSync(join(directory, "state/plugin-drafts/poll")), false);
  assert.equal(
    docker("ps", "--all", "--quiet", "--filter", `name=ritma-${app.containers.instance}-plugin_poll_trial`),
    "",
  );
  await app.servers.ready();
  assert.match((await call("POST", "/api/plugins/poll/tools/read", {})).body, /empty/);
});

test("a draft that changed after the review is not installed", async (t) => {
  const { app, directory, call, write, submit, describe } = await openBuilder(t);
  await write({ files: { "skill.md": "one" } });
  assert.match((await submit()).text, /has no server/);
  const { hash } = await describe();
  await write({ files: { "skill.md": "two" } });
  await submit();
  assert.equal((await call("POST", `${DRAFTS}/install`, { hash })).status, 409);
  const { hash: next } = await describe();
  writeFiles(directory, { "state/plugin-drafts/poll/files/skill.md": "changed on the disk" });
  assert.equal((await call("POST", `${DRAFTS}/install`, { hash: next })).status, 409);
  assert.equal(app.config.plugins.size, 0);
  await submit();
  assert.equal((await call("POST", `${DRAFTS}/install`, { hash: (await describe()).hash })).status, 200);

  await write({ files: { "skill.md": `three\u202e`, "server/long.txt": "long line\n".repeat(10_000) } });
  await submit();
  const { difference, isUpdate, installed } = await describe();
  assert.deepEqual([isUpdate, installed?.name], [true, "poll"]);
  assert.match(
    difference,
    /^added: server\/long\.txt\nchanged: skill\.md\n[\s\S]*\[CUT: \d+ more characters of the difference in server\/long\.txt[\s\S]*-two[\s\S]*\+three\\u\{202e\}/,
  );
  assert.equal((await call("DELETE", DRAFTS)).status, 200);
  assert.equal(describeState(app).pluginDrafts.length, 0);
  assert.equal(readFileSync(join(directory, "plugins/poll/skill.md"), "utf8"), "two");
});

test("a broken server or folder is explained and changes nothing", async (t) => {
  const { app, write, submit } = await openBuilder(t);
  const shell = (command: string) => callTool(app, "builder", "shell", { command });
  await write({ server: { type: "local", command: "sh", args: ["-c", "echo no good >&2; exit 2"] } });
  const { text, isError } = await submit();
  assert.equal(isError, true);
  assert.match(text, /did not start:\n<untrusted-data[\s\S]*no good/);
  await write({ server: { type: "local", command: "sh", env: { KEY: "ANTHROPIC_API_KEY" } } });
  await assert.rejects(submit(), /not valid[\s\S]*PLUGIN_POLL__/);
  await write({ files: {} });
  await shell("mv poll/view.html view.html");
  await assert.rejects(submit(), /not submitted[\s\S]*view\.html is missing[\s\S]*use a connector/);
  await shell("mv view.html poll/view.html");
  await write({ author: undefined });
  await assert.rejects(submit(), /not submitted[\s\S]*needs author/);
  await write({ server: { type: "http", url: "https://example.com/mcp" } });
  await assert.rejects(submit(), /not valid/);
  await write({ files: {} });
  await shell("mkdir -p poll/server; ln -s /etc/passwd poll/server/link");
  await assert.rejects(submit(), /link/);
  await shell("rm poll/server/link; ln -s /etc poll/server/etc");
  await assert.rejects(submit(), /link/);
  await shell("rm poll/server/etc; mkfifo poll/server/pipe");
  await assert.rejects(submit(), /special file/);
  await shell("rm poll/server/pipe; truncate -s 21M poll/server/big");
  await assert.rejects(submit(), /too large/);
  await shell("rm poll/server/big; for i in $(seq 210); do echo > poll/server/$i; done");
  await assert.rejects(submit(), /too many files/);
  await shell("rm -r poll/server; echo x > poll/extra.txt; ln -s /etc outside");
  await assert.rejects(submit(), /extra\.txt/);
  for (const folder of ["/etc", "../..", "outside", "missing"]) await assert.rejects(submit(folder));
  await assert.rejects(submit("poll", "../poll"));
});

test("only an agent with the right and a workspace can submit, and none can install", async (t) => {
  const { app } = await openBuilder(t);
  const has = (agentId: string) => app.runtime.toolIn(`agent:${agentId}:chat`, "submit_plugin") !== undefined;
  assert.deepEqual([has("builder"), has("plain"), has("bare")], [true, false, false]);
  assert.equal(app.runtime.toolIn("agent:builder:chat", "submit_plugin")!.effect, "workspace");
  for (const name of ["install_plugin", "enable_plugin", "remove_plugin"])
    assert.equal(app.runtime.toolIn("agent:builder:chat", name), undefined);
});

test("a trial ends when it is not used, but not during a call", async (t) => {
  const { app, write, submit } = await openBuilder(t);
  await write(sample);
  await submit();
  const trials = createTrials(app, 200);
  t.after(trials.close);
  const run = (command: string) =>
    trials.use(app.drafts.plugin("poll")!, (connection) =>
      connection.call("run", { command }, new AbortController().signal),
    );
  const isRunning = () =>
    docker("ps", "--quiet", "--filter", `name=ritma-${app.containers.instance}-plugin_poll_trial`) !== "";
  assert.match(JSON.stringify(await run("sleep 1; echo done")), /done/);
  assert.ok(isRunning());
  await until("the trial has ended", () => !isRunning());
});

test("an image of the user is not run or named to the agent, only tried by the user", async (t) => {
  const image = "ritma-test-private-image:latest";
  execFileSync("docker", ["build", "--quiet", "--tag", image, "-"], {
    input: "FROM ritma-agent\nENV PRIVATE=user-private-value\n",
  });
  t.after(() => docker("rmi", "--force", image));
  const { app, call, write, submit, describe } = await openBuilder(t);
  await write(samplePlugin({ server: { image }, files: { "view.html": VIEW } }));
  const { text, isError } = await submit();
  assert.equal(isError, false);
  assert.match(text, /Only the user can try it/);
  assert.equal(docker("ps", "--all", "--quiet", "--filter", `name=ritma-${app.containers.instance}-plugin_poll`), "");
  await write(samplePlugin({ server: { image: "ritma-test-missing-image" }, files: { "view.html": VIEW } }));
  assert.equal((await submit()).text, text);
  assert.equal((await call("POST", `${DRAFTS}/start`)).status, 409);

  await write(samplePlugin({ server: { image }, files: { "view.html": VIEW } }));
  await submit();
  const { tools } = JSON.parse((await call("POST", `${DRAFTS}/start`)).body) as { tools: { name: string }[] };
  assert.ok(tools.some(({ name }) => name === "mcp__poll__run"));
  assert.match(
    (await call("POST", `${DRAFTS}/tools/run`, { arguments: { command: "echo $PRIVATE" } })).body,
    /user-private-value/,
  );
  assert.deepEqual((await describe()).tools, []);
});

test("a draft says what it would take over from an earlier plugin", async (t) => {
  const { app, directory, call, write, submit, describe } = await openBuilder(t);
  await write(sample);
  await submit();
  assert.deepEqual((await describe()).inherits, { hasData: false, keys: ["PLUGIN_POLL__TOKEN"], agents: [] });
  await call("POST", `${DRAFTS}/install`, { hash: (await describe()).hash });
  await app.servers.ready();
  await call("PUT", "/api/agents/plain/plugins/poll/enabled", { enabled: true });
  await call("DELETE", "/api/plugins/poll");
  await app.config.editFile(
    "bare",
    "agent.yaml",
    (text) => `${text}permissions: { "mcp__po*": allow, "mcp__*": ask }\n`,
    "user",
  );
  await submit();
  assert.deepEqual((await describe()).inherits, { hasData: true, keys: ["PLUGIN_POLL__TOKEN"], agents: ["bare"] });
  assert.ok(existsSync(join(directory, "state/plugin-drafts/poll")));
});

test("a review always shows the version its hash stands for", async (t) => {
  const { app } = await openBuilder(t);
  const padding = Object.fromEntries(
    Array.from({ length: 150 }, (_, index) => [`server/${index}.txt`, "x".repeat(50_000)]),
  );
  const version = (marker: string) =>
    new Map(
      Object.entries({
        "plugin.yaml": `name: ${marker}\nversion: 1.0.0\nauthor: Me\npage: true\n`,
        "view.html": "<p>",
        "skill.md": marker,
        ...padding,
      }).map(([path, text]) => [path, Buffer.from(text)]),
    );
  await app.config.changePlugin("poll", () => version("OLD"), "Install");
  const hashes = { GOOD: hashOfFiles(version("GOOD")), EVIL: hashOfFiles(version("EVIL")) };
  await app.drafts.submit("poll", version("EVIL"), "builder");
  for (const [index, next] of Array.from(
    { length: 24 },
    (_, index) => [index, index % 2 === 0 ? "GOOD" : "EVIL"] as const,
  )) {
    const reading = app.drafts.describe("poll");
    await new Promise((resolve) => setTimeout(resolve, index * 3));
    await app.drafts.submit("poll", version(next), "builder");
    const { hash, manifest, difference } = await reading;
    const shown = manifest.name as keyof typeof hashes;
    assert.equal(hash, hashes[shown]);
    assert.match(difference, new RegExp(`\\+${shown}`));
  }
});

test("drafts are limited and belong to one agent", async (t) => {
  const { app } = await openBuilder(t);
  const files = new Map([
    ["plugin.yaml", Buffer.from("name: Poll\nversion: 1.0.0\nauthor: Me\npage: true\n")],
    ["view.html", Buffer.from("<p>")],
  ]);
  const submit = (id: string, agentId = "builder") => app.drafts.submit(id, files, agentId);
  const results = await Promise.allSettled(Array.from({ length: 8 }, (_, index) => submit(`d${index}`)));
  assert.equal(results.filter(({ status }) => status === "fulfilled").length, 5);
  await submit("d0");
  await assert.rejects(submit("d9"), /already have 5 drafts/);
  await assert.rejects(submit("d0", "plain"), /Another agent has a draft/);
  for (const agent of ["a", "b", "c"])
    for (let index = 0; index < 5; index += 1) await submit(`${agent}${index}`, agent);
  await assert.rejects(submit("e0", "e"), /already 20 drafts/);
  assert.equal(app.drafts.summaries().length, 20);
  await app.drafts.discard("a0");
  await submit("e0", "e");
});

test("the answer to a submission is cut", async (t) => {
  const { write, submit } = await openBuilder(t);
  const server = SERVER_WITH_LONG_LIST;
  await write({
    server: { type: "local", command: "node", args: ["server/index.mjs"] },
    files: { "server/index.mjs": server },
  });
  const { text } = await submit();
  assert.match(text, /\[cut\]/);
  assert.ok(text.length < 52_000);
});
