import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import type { App } from "../src/server/app.ts";
import { dockerOrThrow } from "../src/server/containers/docker.ts";
import { hostNetworks } from "../src/server/containers/guard.ts";
import { collectProblems } from "../src/server/problems.ts";
import { YOU } from "../src/shared/mcpServers.ts";
import { createDataDirectory, openTestApp, type TestPlugin, type TestSetup, until } from "./support/app.ts";
import { callTool } from "./support/callTool.ts";
import { docker } from "./support/docker.ts";
import { listen } from "./support/listen.ts";
import { removePlugins, samplePlugin, VIEW } from "./support/samplePlugin.ts";
import { openSignedInServer } from "./support/server.ts";

const PROVIDER_KEY = "sk-provider-key-must-stay-out";
const PLUGIN_KEY = "plugin-key-of-the-vault";

async function openPlugins(t: TestContext, plugins: Record<string, TestPlugin>, agents: TestSetup["agents"]) {
  const directory = createDataDirectory(t, {
    agents,
    plugins,
    secrets: { APP_PASSWORD: "demo", ANTHROPIC_API_KEY: PROVIDER_KEY, PLUGIN_VAULT__TOKEN: PLUGIN_KEY },
  });
  const { app, close } = await openTestApp(t, directory, () => ({ text: "ok" }));
  const { instance } = app.containers;
  t.after(async () => {
    await close();
    const remaining = ["ps", "network"].map((kind) =>
      docker(
        ...(kind === "ps" ? ["ps", "--all"] : ["network", "ls"]),
        "--quiet",
        "--filter",
        `label=app.instance=${instance}`,
      ),
    );
    removePlugins(instance, Object.keys(plugins));
    for (const agent of Object.keys(agents))
      execFileSync("docker", ["volume", "rm", "--force", `ritma-${instance}-${agent}`], { stdio: "ignore" });
    assert.deepEqual(remaining, ["", ""]);
  });
  return { app, directory, close };
}

const connected = (app: App, agentId: string, plugin: string) =>
  until(
    `${plugin} is connected`,
    () => {
      const status = app.servers.statuses(agentId).find(({ name }) => name === plugin);
      if (status?.status === "failed") throw new Error(status.detail);
      return status?.status === "connected";
    },
    60_000,
  );

const reach = (url: string) => `curl -sk -m 6 -o /dev/null -w '%{http_code}' ${url} || echo blocked`;

test("a plugin runs confined and sees nothing of the app", async (t) => {
  const vault = samplePlugin({ data: true, server: { env: { TOKEN: "PLUGIN_VAULT__TOKEN" } } });
  const { app, directory } = await openPlugins(
    t,
    { vault },
    { alice: { tools: ["shell"], plugins: ["vault"] }, bob: { tools: ["shell"] } },
  );
  await connected(app, "alice", "vault");
  const run = async (command: string) => (await callTool(app, "alice", "mcp__vault__run", { command })).text;

  const facts = await run(
    "id -u; pwd; grep CapEff /proc/self/status; touch /etc/x /plugin/x; ls /sys/class/net; echo $TOKEN; env; mount; cat /proc/*/environ | tr '\\0' '\\n'; ls / /workspace /home /var/run",
  );
  assert.match(facts, /\n1000\n\/plugin\nCapEff:\s+0000000000000000\n/);
  assert.match(facts, /'\/etc\/x': Read-only file system[\s\S]*'\/plugin\/x': (Read-only|Permission)/);
  assert.match(facts, new RegExp(`\\nlo\\n${PLUGIN_KEY}\\n`));
  for (const hidden of [PROVIDER_KEY, directory, "docker.sock", "APP_PASSWORD"])
    assert.ok(!facts.includes(hidden), hidden);
  assert.match(await run(reach("http://1.1.1.1")), /blocked/);
  const { text } = await callTool(app, "alice", "shell", {
    command: "env; ls -R /data /plugin 2>&1; cat /proc/*/environ 2>/dev/null",
  });
  assert.ok(!text.includes(PLUGIN_KEY));
  assert.match(text, /'\/data': No such file/);
  assert.equal(app.runtime.toolIn("agent:bob:chat", "mcp__vault__run"), undefined);
});

test("listed hosts are reached and nothing else is", async (t) => {
  if (
    !(await fetch("https://example.com").then(
      ({ ok }) => ok,
      () => false,
    ))
  )
    return t.skip("no internet");
  const { app } = await openPlugins(
    t,
    { net: samplePlugin({ server: { hosts: ["example.com:443"] } }), open: samplePlugin({ server: { hosts: "any" } }) },
    { alice: { plugins: ["net", "open"] } },
  );
  await connected(app, "alice", "net");
  await connected(app, "alice", "open");
  const run = async (plugin: string, command: string) =>
    (await callTool(app, "alice", `mcp__${plugin}__run`, { command })).text;

  assert.match(await run("net", "curl -s -m 10 -o /dev/null -w '%{http_code}' https://example.com"), /\n200\n/);
  const { port } = new URL(await listen(t, (_request, response) => void response.end("private"), "0.0.0.0"));
  const machine = `http://host.docker.internal:${port}`;
  const namedHost = ["--add-host", "host.docker.internal:host-gateway"];
  const home = hostNetworks()
    .map((cidr) => cidr.split("/")[0]!)
    .find((address) => !address.startsWith("127."));
  for (const target of [machine, `http://${home}:${port}`])
    assert.equal(
      await dockerOrThrow(["run", "--rm", ...namedHost, "ritma-agent", "curl", "-s", "-m", "5", target]),
      "private",
    );
  const targets = [
    "https://github.com",
    "http://example.com",
    "https://1.1.1.1",
    machine,
    `http://${home}:${port}`,
    "http://127.0.1.2:443",
    "http://169.254.169.254",
  ];
  for (const target of targets) assert.match(await run("net", reach(target)), /blocked/, target);
  const lookup = (server: string) =>
    `node -e 'const { Resolver } = require("dns").promises; const r = new Resolver({ timeout: 1500, tries: 1 }); ${server && `r.setServers(["${server}"]);`} r.resolve4("github.com").then(() => console.log("resolved"), (e) => console.log("no answer", e.code))'`;
  for (const server of ["", "127.0.0.11", "1.1.1.1"])
    assert.match(await run("net", lookup(server)), /no answer/, server);
  assert.match(await run("net", "getent hosts github.com || echo unknown"), /unknown/);
  assert.match(await run("net", "nft list ruleset; grep CapEff /proc/self/status"), /CapEff:\s+0000000000000000/);

  assert.match(await run("open", "curl -s -m 10 -o /dev/null -w '%{http_code}' https://example.com"), /\n200\n/);
  for (const target of [`http://${home}:${port}`, machine, "http://192.168.1.1", "http://169.254.169.254"])
    assert.match(await run("open", reach(target)), /blocked/, target);
});

test("one shared process keeps its data through restarts, and separate ones do not share", async (t) => {
  const plugins = {
    sheet: samplePlugin({ data: true, files: { "view.html": VIEW } }),
    solo: samplePlugin({ files: { "view.html": VIEW } }),
  };
  const { app } = await openPlugins(t, plugins, {
    alice: { plugins: ["sheet", "solo"] },
    bob: { plugins: ["sheet", "solo"] },
  });
  const { call } = await openSignedInServer(t, app, "demo");
  for (const agent of ["alice", "bob"]) for (const plugin of ["sheet", "solo"]) await connected(app, agent, plugin);
  const { instance } = app.containers;
  const names = () =>
    docker("ps", "--filter", `label=app.instance=${instance}`, "--format", "{{.Names}}").split("\n").sort();
  await until("your own copy runs", () => names().length === 4, 30_000);
  assert.deepEqual(
    names(),
    ["sheet_you", "solo_agent_alice", "solo_agent_bob", "solo_you"].map((name) => `ritma-${instance}-plugin_${name}`),
  );
  assert.deepEqual(
    app.servers.statuses("alice").map(({ name, isShared }) => [name, isShared]),
    [
      ["sheet", true],
      ["solo", false],
    ],
  );

  const changes = () => app.servers.summary("sheet").changes;
  await callTool(app, "alice", "mcp__sheet__write", { text: "kept" });
  assert.equal(changes(), 1);
  assert.match((await callTool(app, "bob", "mcp__sheet__read", {})).text, /\nkept\n/);
  assert.equal(changes(), 1);
  await callTool(app, "bob", "mcp__sheet__fail", {});
  assert.equal(changes(), 2);

  await app.servers.reconnect({ owner: YOU, id: "sheet" });
  const fromScreen = async () => JSON.parse((await call("POST", "/api/plugins/sheet/tools/read", {})).body);
  assert.deepEqual(await fromScreen(), { content: [{ type: "text", text: "kept" }] });
  assert.equal((await call("DELETE", "/api/plugins/sheet/data")).status, 200);
  assert.deepEqual(await fromScreen(), { content: [{ type: "text", text: "empty" }] });
  await callTool(app, "alice", "mcp__sheet__write", { text: "again" });
  assert.equal((await call("DELETE", "/api/plugins/sheet")).status, 200);
  const volume = () => docker("volume", "ls", "--quiet", "--filter", `name=ritma-${instance}-plugin_sheet_data`);
  assert.notEqual(volume(), "");
  assert.equal((await call("DELETE", "/api/plugins/sheet/data")).status, 200);
  assert.equal(volume(), "");
  await until(
    "its image is removed",
    () => docker("image", "ls", "--quiet", "--filter", `reference=ritma-plugin:${instance}-sheet.*`) === "",
  );
  assert.deepEqual(collectProblems(app), []);
});

test("agents exchange files with a plugin through their workspace", async (t) => {
  const { app } = await openPlugins(
    t,
    { files: samplePlugin() },
    { alice: { tools: ["files", "shell"], plugins: ["files"] }, bare: { plugins: ["files"] } },
  );
  await connected(app, "alice", "files");
  await connected(app, "bare", "files");
  const measure = app.runtime.toolIn("agent:alice:chat", "mcp__files__measure")!;
  assert.match(JSON.stringify(measure.parameters), /"file":\{"type":"string","description":"The file\. The path/);
  await callTool(app, "alice", "write_file", { path: "in/a.txt", content: "hello" });
  assert.match((await callTool(app, "alice", "mcp__files__measure", { file: "in/a.txt" })).text, /\na\.txt hello\n/);
  assert.match(
    (await callTool(app, "alice", "mcp__files__export", {})).text,
    /Saved the file \/workspace\/chat\/result\.txt/,
  );
  assert.match(
    (await callTool(app, "alice", "mcp__files__export", {})).text,
    /Saved the file \/workspace\/chat\/result-1\.txt/,
  );
  assert.equal((await callTool(app, "alice", "read_file", { path: "result.txt" })).text, "exported");

  await callTool(app, "alice", "shell", {
    command: "ln -s /etc/passwd link; truncate -s 11M big; ln -s /proc/1/environ env",
  });
  for (const file of ["/etc/passwd", "../../etc/passwd", "link", "env", "missing", "in"])
    await assert.rejects(callTool(app, "alice", "mcp__files__measure", { file }));
  await assert.rejects(callTool(app, "alice", "mcp__files__measure", { file: "big" }), /at most 10 MB/);
  await assert.rejects(
    callTool(app, "alice", "mcp__files__measure", { file: { name: "x", data: "" } }),
    /path of a file/,
  );
  await assert.rejects(callTool(app, "bare", "mcp__files__measure", { file: "a.txt" }), /no workspace/);
  assert.match((await callTool(app, "bare", "mcp__files__export", {})).text, /could not be saved.*no workspace/);
});

test("a large answer does not end the connection", async (t) => {
  const { app } = await openPlugins(t, { big: samplePlugin({}) }, { alice: { plugins: ["big"] } });
  await connected(app, "alice", "big");
  const run = async (command: string) => (await callTool(app, "alice", "mcp__big__run", { command })).text;
  assert.match(await run("head -c 14000000 /dev/zero | tr '\\0' a"), /a\n\[cut\]/);
  assert.match(await run("echo still here"), /still here/);
});

test("a plugin with a dead guard is started again, never without its rules", async (t) => {
  const { app } = await openPlugins(
    t,
    { net: samplePlugin({ server: { hosts: ["example.com:443"] } }) },
    { alice: { plugins: ["net"] } },
  );
  await connected(app, "alice", "net");
  const container = `ritma-${app.containers.instance}-plugin_net_agent_alice`;
  const idOf = (name: string) => docker("inspect", "--format", "{{.Id}}", name);
  const first = idOf(container);
  await app.containers.mcpServers.checkNetworks();
  assert.equal(idOf(container), first);
  docker("kill", `${container}_guard`);
  assert.match((await callTool(app, "alice", "mcp__net__run", { command: reach("https://1.1.1.1") })).text, /blocked/);
  await app.containers.mcpServers.checkNetworks();
  await until("it is no longer called connected", () => app.servers.statuses("alice")[0]!.status !== "connected");
  await until("it runs again", () => app.servers.statuses("alice")[0]!.status === "connected", 60_000);
  assert.notEqual(idOf(container), first);
  assert.equal(docker("inspect", "--format", "{{.State.Running}}", `${container}_guard`), "true");
});

const EXHAUST = `python3 -c "
import socket
held = []
for i in range(2000):
    each = socket.socket(); each.settimeout(2)
    try:
        each.connect(('127.0.1.1', 443)); each.setblocking(False); each.send(b'x' * 200000)
        held.append(each)
    except OSError: pass
print('tried')
"`;

const HOLD_IDLE = `python3 -c "
import socket, time
held = [socket.create_connection(('127.0.1.1', 443)) for i in range(90)]
time.sleep(1)
def is_open(each):
    each.setblocking(False)
    try: return each.recv(1) != b''
    except BlockingIOError: return True
    except OSError: return False
print('open', sum(map(is_open, held)))
"`;

test("a plugin cannot exhaust its forwarder", async (t) => {
  const { app } = await openPlugins(
    t,
    { net: samplePlugin({ server: { hosts: ["example.com:443"] } }) },
    { alice: { plugins: ["net"] } },
  );
  await connected(app, "alice", "net");
  assert.match((await callTool(app, "alice", "mcp__net__run", { command: EXHAUST })).text, /tried/);
  const { text: open } = await callTool(app, "alice", "mcp__net__run", { command: HOLD_IDLE });
  const stillOpen = Number(/open (\d+)/.exec(open)![1]);
  assert.ok(stillOpen <= 64, open);
  const guard = `ritma-${app.containers.instance}-plugin_net_agent_alice_guard`;
  assert.equal(docker("inspect", "--format", "{{.State.Running}} {{.State.OOMKilled}}", guard), "true false");
  if (
    !(await fetch("https://example.com").then(
      ({ ok }) => ok,
      () => false,
    ))
  )
    return;
  const answer = await until(
    "it forwards again",
    async () => {
      const { text } = await callTool(app, "alice", "mcp__net__run", {
        command: "curl -s -m 10 -o /dev/null -w '%{http_code}' https://example.com",
      });
      return text.includes("200") && text;
    },
    30_000,
  );
  assert.match(answer, /\n200\n/);
});

const FAILING_DOCKER = (real: string, log: string) => `#!/bin/sh
echo "$*" >> "${log}"
case "$*" in "exec --interactive "*_guard" nft "*) echo "no rules" >&2; exit 1;; esac
exec "${real}" "$@"
`;

test("a plugin stays off when its network rules cannot be set", async (t) => {
  const directory = mkdtempSync(join(tmpdir(), "ritma-docker-"));
  const log = join(directory, "log");
  writeFileSync(
    join(directory, "docker"),
    FAILING_DOCKER(execFileSync("which", ["docker"], { encoding: "utf8" }).trim(), log),
    { mode: 0o755 },
  );
  const path = process.env.PATH;
  process.env.PATH = `${directory}:${path}`;
  t.after(() => {
    process.env.PATH = path;
    rmSync(directory, { recursive: true, force: true });
  });
  const { app } = await openPlugins(
    t,
    { net: samplePlugin({ server: { hosts: "any" } }) },
    { alice: { plugins: ["net"] } },
  );
  await app.servers.ready();
  const [status] = app.servers.statuses("alice");
  assert.equal(status!.status, "failed");
  assert.match(status!.detail, /network block could not be set, so this stays off/);
  assert.doesNotMatch(readFileSync(log, "utf8"), /^(start --attach|create --interactive)/m);
  assert.equal(docker("ps", "--all", "--quiet", "--filter", `name=ritma-${app.containers.instance}-plugin_net`), "");
});

test("the unnamed volumes of an image go with the container", async (t) => {
  const image = "ritma-test-volume-image:latest";
  execFileSync("docker", ["build", "--quiet", "--tag", image, "-"], { input: "FROM ritma-agent\nVOLUME /cache\n" });
  t.after(() => docker("rmi", "--force", image));
  const { app } = await openPlugins(
    t,
    { cache: samplePlugin({ data: true, server: { image } }) },
    { alice: { plugins: ["cache"] } },
  );
  await connected(app, "alice", "cache");
  const container = `ritma-${app.containers.instance}-plugin_cache_you`;
  const volumes = docker(
    "inspect",
    "--format",
    '{{range .Mounts}}{{if eq .Type "volume"}}{{.Name}} {{end}}{{end}}',
    container,
  )
    .split(" ")
    .filter(Boolean);
  const named = `ritma-${app.containers.instance}-plugin_cache_data`;
  assert.equal(volumes.length, 2);
  await app.servers.reconnect({ owner: YOU, id: "cache" });
  const exists = (name: string) => docker("volume", "ls", "--quiet", "--filter", `name=${name}`) !== "";
  assert.deepEqual(volumes.map((name) => [name === named, exists(name)]).sort(), [
    [false, false],
    [true, true],
  ]);
});
