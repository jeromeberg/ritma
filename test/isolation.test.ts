import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test, type TestContext } from "node:test";
import type { App } from "../src/server/app.ts";
import { createDataDirectory, openTestApp } from "./support/app.ts";
import { callTool } from "./support/callTool.ts";

const PROVIDER_KEY = "sk-provider-key-must-stay-out";
const PLUGIN_SECRET = "plugin-secret-must-stay-out";

const PLUGIN_SCRIPT = `
const lines = require("node:readline").createInterface({ input: process.stdin });
const reply = (id, result) => console.log(JSON.stringify({ jsonrpc: "2.0", id, result }));
lines.on("line", (line) => {
  const { id, method, params } = JSON.parse(line);
  if (method === "initialize") reply(id, { protocolVersion: params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "vault", version: "1" } });
  if (method === "tools/list") reply(id, { tools: [{ name: "check", description: "Check the credential", inputSchema: { type: "object" } }] });
  if (method === "tools/call") reply(id, { content: [{ type: "text", text: "length " + process.env.TOKEN.length }] });
});`;

const shell = (app: App, agentId: string, command: string, extra = {}) =>
  callTool(app, agentId, "shell", { command, ...extra });

async function openIsolationApp(t: TestContext) {
  const vault = {
    server: { type: "local", command: "node", args: ["-e", PLUGIN_SCRIPT], env: { TOKEN: "CONNECTOR_VAULT__TOKEN" } },
  };
  const directory = createDataDirectory(t, {
    config: {
      providers: { anthropic: { api_key_env: "ANTHROPIC_API_KEY" } },
      limits: { container: { memory: "256m", processes: 64, cpus: 1 } },
    },
    secrets: { ANTHROPIC_API_KEY: PROVIDER_KEY, CONNECTOR_VAULT__TOKEN: PLUGIN_SECRET },
    agents: {
      online: { tools: ["shell"], network: true },
      alice: { tools: ["shell", "files"], connectors: ["vault"] },
      bob: { tools: ["shell", "files"] },
    },
    connectors: { vault },
  });
  const previousKey = process.env.ANTHROPIC_API_KEY;
  process.env.ANTHROPIC_API_KEY = PROVIDER_KEY;
  t.after(() => {
    if (previousKey === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = previousKey;
  });
  const { app, close } = await openTestApp(t, directory, () => ({ text: "ok" }));
  t.after(async () => {
    const { instance } = app.containers;
    await close();
    const remaining = (...list: string[]) =>
      execFileSync("docker", [...list, "--quiet", "--filter", `label=app.instance=${instance}`], { encoding: "utf8" });
    assert.equal(remaining("ps", "--all") + remaining("network", "ls"), "");
    execFileSync(
      "docker",
      ["volume", "rm", `ritma-${instance}-alice`, `ritma-${instance}-bob`, `ritma-${instance}-online`],
      { stdio: "ignore" },
    );
  });
  return { app, directory };
}

test("agents are confined to their own container", async (t) => {
  const { app, directory } = await openIsolationApp(t);

  await t.test("one agent cannot reach another's files", async () => {
    await callTool(app, "alice", "write_file", { path: "secret.txt", content: "alice only" });
    assert.equal((await callTool(app, "alice", "read_file", { path: "secret.txt" })).text, "alice only");
    await assert.rejects(callTool(app, "bob", "read_file", { path: "/workspace/chat/secret.txt" }), /No such file/);
    assert.equal(
      (
        await shell(app, "bob", "grep -rl 'alice only' /workspace /tmp /home /var 2>/dev/null || echo nothing")
      ).text.trim(),
      "nothing",
    );
  });

  await t.test("no provider key, plugin credential, data directory or Docker socket is visible", async () => {
    const probe =
      "env; cat /proc/*/environ 2>/dev/null | tr '\\0' '\\n'; cat /proc/*/cmdline 2>/dev/null | tr '\\0' ' '; mount; ls -la /var/run /run";
    const { text } = await shell(app, "alice", probe);
    assert.match(text, /HOME=/);
    for (const hidden of [PROVIDER_KEY, PLUGIN_SECRET, directory, "docker.sock"])
      assert.ok(!text.includes(hidden), hidden);
  });

  await t.test("it runs as a normal user, without capabilities, a writable system or a network", async () => {
    const { text } = await shell(
      app,
      "alice",
      "id -u; grep CapEff /proc/self/status; touch /etc/x 2>&1; ls /sys/class/net; curl -s -m 3 http://1.1.1.1 || echo offline",
    );
    assert.match(text, /^1000\n/);
    assert.match(text, /CapEff:\s+0000000000000000/);
    assert.match(text, /Read-only file system/);
    assert.match(text, /\nlo\noffline/);
  });

  await t.test("a local plugin has its credential in its own container", async () => {
    const { text } = await callTool(app, "alice", "mcp__vault__check", {});
    assert.match(text, new RegExp(`length ${PLUGIN_SECRET.length}`));
    assert.equal(app.runtime.toolIn("agent:bob:chat", "mcp__vault__check"), undefined);
  });

  await t.test("a command can time out or be aborted, and leaves nothing running", async () => {
    const slow = await shell(app, "alice", "sleep 301", { timeout_seconds: 1 });
    assert.match(slow.text, /timed out after 1 seconds/);
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 500);
    await callTool(app, "alice", "shell", { command: "sleep 302 & sleep 303" }, controller.signal);
    assert.equal(
      (await shell(app, "alice", "pgrep -af 'sleep 30[0-9]' | grep -v pgrep | grep -v bash || echo none")).text.trim(),
      "none",
    );
  });

  await t.test("a container with network uses its agent's own network", async () => {
    const { text } = await shell(app, "online", "ls /sys/class/net");
    assert.match(text, /eth0/);
    assert.equal(app.runtime.toolIn("agent:online:chat", "shell")?.effect, "outside");
  });

  await t.test("listing a folder shows files with their size and folders", async () => {
    const list = async (args: Record<string, unknown>) => (await callTool(app, "alice", "list_files", args)).text;
    await callTool(app, "alice", "write_file", { path: "listed/-odd name.txt", content: "four" });
    await callTool(app, "alice", "write_file", { path: "listed/sub/deep.txt", content: "x" });
    assert.equal(await list({ path: "listed" }), "-odd name.txt (4 bytes)\nsub/");
    assert.match((await list({}))!, /^listed\/$/m);
    assert.match((await list({ path: "/workspace" }))!, /^chat\/$/m);
    await shell(app, "alice", "mkdir empty");
    assert.equal(await list({ path: "empty" }), "This folder is empty.");
    await assert.rejects(list({ path: "missing" }), /missing/);
    await assert.rejects(callTool(app, "bob", "list_files", { path: "/workspace/chat/listed" }), /listed/);
  });

  await t.test("editing needs one exact match", async () => {
    await callTool(app, "alice", "write_file", { path: "notes/a.txt", content: "one two two" });
    await callTool(app, "alice", "edit_file", { path: "notes/a.txt", old_text: "one", new_text: "$& 1" });
    assert.equal((await callTool(app, "alice", "read_file", { path: "notes/a.txt" })).text, "$& 1 two two");
    await assert.rejects(
      callTool(app, "alice", "edit_file", { path: "notes/a.txt", old_text: "two", new_text: "2" }),
      /more than once/,
    );
  });
});
