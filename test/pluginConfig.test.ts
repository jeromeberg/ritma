import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { stringify } from "yaml";
import { pluginManifestSchema } from "../src/server/config/pluginManifest.ts";
import { readPlugin } from "../src/server/config/plugin.ts";
import { memoryFolder } from "../src/server/config/pluginFolder.ts";
import { openConfigStore } from "../src/server/config/store.ts";
import { collectProblems } from "../src/server/problems.ts";
import { createDataDirectory, openTestApp, until, writeFiles } from "./support/app.ts";

const git = (directory: string, ...args: string[]) =>
  execFileSync("git", args, { cwd: directory, encoding: "utf8" }).trim();
const local = { type: "local", command: "node" };
const accepts = (id: string, manifest: object) =>
  pluginManifestSchema(id).safeParse({ name: "Mail", page: true, ...manifest }).success;

test("a plugin asks only for its own keys", () => {
  const withKey = (key: string) => accepts("mail", { server: { ...local, env: { PASSWORD: key } } });
  assert.ok(withKey("PLUGIN_MAIL__PASSWORD"));
  for (const key of [
    "PLUGIN_MAIL_X__PASSWORD",
    "ANTHROPIC_API_KEY",
    "APP_PASSWORD",
    "PLUGIN_MAIL__",
    "PLUGIN_MAIL",
    "plugin_mail__x",
  ])
    assert.equal(withKey(key), false, key);
  assert.equal(accepts("mail-x", { server: { ...local, env: { PASSWORD: "PLUGIN_MAIL__PASSWORD" } } }), false);
  for (const name of ["PATH", "DOCKER_HOST", "HTTPS_PROXY", "A=B"])
    assert.equal(accepts("mail", { server: { ...local, env: { [name]: "PLUGIN_MAIL__X" } } }), false, name);
});

test("hosts are full names with a port", () => {
  const withHost = (host: string) => accepts("mail", { server: { ...local, hosts: [host] } });
  assert.ok(withHost("imap.example.com:993"));
  assert.ok(accepts("mail", { server: { ...local, hosts: "any" } }));
  for (const host of [
    "1.2.3.4:80",
    "[::1]:80",
    "localhost:80",
    "example.com",
    "example.com:0",
    "example.com:70000",
    "*.example.com:443",
    "Example.com:443",
    "https://example.com:443",
    "0x7f.1:80",
    "example.com.:443",
  ]) {
    assert.equal(withHost(host), false, host);
  }
});

test("a manifest is strict and data needs a local server", () => {
  assert.equal(accepts("mail", { colour: "red" }), false);
  assert.equal(accepts("mail", { data: true }), false);
  assert.equal(accepts("mail", { server: { type: "http", url: "https://example.com" } }), false);
  assert.equal(accepts("mail", { data: true, server: local }), true);
  assert.equal(accepts("mail", { events: ["received"], data: true, server: local }), true);
  assert.equal(accepts("mail", { events: ["received"], server: local }), false);
  assert.equal(accepts("mail", { events: ["New mail"], data: true, server: local }), false);
  assert.equal(accepts("mail", { opens: [".CSV"] }), false);
  assert.equal(accepts("mail", { page: false }), false);
  assert.equal(accepts("mail", { page: false, opens: ["csv"] }), true);
  assert.equal(accepts("mail", { version: "1.20.0", author: "Me", website: "https://example.com/mail" }), true);
  for (const version of [1, "1.0", "v1.0.0", "1.0.0-beta", "01.0.0"])
    assert.equal(accepts("mail", { version }), false, String(version));
  for (const website of ["http://example.com", "javascript:alert(1)", "example.com", "data:text/html,x"])
    assert.equal(accepts("mail", { website }), false, website);
});

test("a plugin folder has only the known files", async () => {
  const read = (files: Record<string, string>) =>
    readPlugin(
      "mail",
      memoryFolder(
        new Map(
          Object.entries({ "plugin.yaml": "name: Mail\npage: true\n", "view.html": "<p>", ...files }).map(
            ([path, text]) => [path, Buffer.from(text)],
          ),
        ),
      ),
    );
  assert.equal(
    (await read({ "server/a/b.js": "1", "skill.md": "How to use it", "view.html": "<p>" })).skill?.instructions,
    "How to use it",
  );
  for (const path of [
    "notes.txt",
    "server/../x",
    "server/.git/config",
    "server/a\nb",
    "/etc/x",
    "server//x",
    "images/a.svg",
    "images/a.html",
    "images/../a.png",
    "a.png",
    "readme.md",
    "Server/x",
    "server\\x",
  ])
    await assert.rejects(read({ [path]: "x" }));
  assert.equal((await read({ "README.md": "# Mail", "images/a/Inbox.PNG": "x" })).files.length, 4);
  await assert.rejects(read({ "README.md": "x".repeat(100_001) }), /README\.md is too large/);
  await assert.rejects(read({ "server/a": "1", "server/A": "2" }));
  await assert.rejects(
    readPlugin("mail", memoryFolder(new Map([["plugin.yaml", Buffer.from("name: Mail\npage: true\n")]]))),
    /view\.html is missing.*use a connector/,
  );
  await assert.rejects(
    read(Object.fromEntries(Array.from({ length: 201 }, (_, index) => [`server/${index}`, "x"]))),
    /200/,
  );
  await assert.rejects(read({ "server/big": "x".repeat(20 * 1024 * 1024) }), /20/);
});

const MANIFEST = Buffer.from("name: Mail\nversion: 1.0.0\nauthor: Me\npage: true\n");
const VIEW_FILE = ["view.html", Buffer.from("<p>")] as const;

async function openStore(t: TestContext) {
  const directory = createDataDirectory(t, {
    agents: { coder: { plugins: ["mail"] }, other: { plugins: ["mail"] } },
    plugins: { mail: { description: "one" } },
  });
  const store = await openConfigStore(directory);
  t.after(() => store.close());
  return { directory, store };
}

test("an invalid or linked plugin keeps its last valid version", async (t) => {
  const { directory, store } = await openStore(t);
  assert.equal(git(directory, "status", "--porcelain"), "");
  writeFiles(directory, { "plugins/mail/plugin.yaml": stringify({ name: "Mail", colour: "red" }) });
  const problem = await until("the error shows", () => store.problems[0]);
  assert.equal(problem.path, "plugins/mail");
  assert.equal(store.plugins.get("mail")?.manifest.description, "one");

  writeFiles(directory, {
    "plugins/mail/plugin.yaml": stringify({ name: "Mail", page: true, description: "two" }),
    "plugins/mail/server/run.sh": "exit",
  });
  await until(
    "the edit applies",
    () => store.plugins.get("mail")?.manifest.description === "two" && store.problems.length === 0,
  );
  await until("it is committed", () => git(directory, "status", "--porcelain") === "");

  symlinkSync("/etc/passwd", join(directory, "plugins/mail/server/link"));
  assert.match((await until("the link is refused", () => store.problems[0])).message, /link/);
  assert.equal(store.plugins.get("mail")?.files.includes("server/link"), false);
  rmSync(join(directory, "plugins/mail"), { recursive: true });
  symlinkSync(join(directory, "agents"), join(directory, "plugins/mail"));
  await store.reload();
  assert.ok(store.problems.length > 0);
});

test("a plugin is changed, turned off and removed in one commit each", async (t) => {
  const { directory, store } = await openStore(t);
  await store.setServerEnabled("plugin", "mail", false);
  assert.deepEqual(store.global.disabled_plugins, ["mail"]);
  const files = new Map([["plugin.yaml", MANIFEST], VIEW_FILE, ["server/run.sh", Buffer.from("exit")]]);
  await store.changePlugin("mail", () => files, "Install");
  await assert.rejects(
    store.changePlugin("mail", () => new Map([["plugin.yaml", Buffer.from("colour: red\n")], VIEW_FILE]), "Break"),
    /Nothing was changed/,
  );
  assert.deepEqual(store.plugins.get("mail")?.files, ["plugin.yaml", "server/run.sh", "view.html"]);
  await assert.rejects(
    store.changePlugin(
      "mail",
      () => new Map([["plugin.yaml", Buffer.from("name: Mail\nauthor: Me\npage: true\n")], VIEW_FILE]),
      "Unversioned",
    ),
    /plugin\.yaml needs version/,
  );
  await store.changePlugin("mail", () => new Map([["plugin.yaml", MANIFEST], VIEW_FILE]), "Shrink");
  assert.equal(existsSync(join(directory, "plugins/mail/server")), false);
  await store.removeServer("plugin", "mail");
  assert.equal(existsSync(join(directory, "plugins/mail")), false);
  assert.deepEqual(
    [store.global.disabled_plugins, store.agents.get("coder")?.plugins, store.agents.get("other")?.plugins],
    [[], [], []],
  );
  assert.equal(git(directory, "status", "--porcelain"), "");
  assert.equal(git(directory, "log", "-1", "--format=%s"), "Remove the plugin mail");
  assert.doesNotMatch(readFileSync(join(directory, "config.yaml"), "utf8"), /mail/);
});

test("removing a plugin removes its rules from every agent", async (t) => {
  const permissions = { mcp__mail__send: "allow", "mcp__mail__*": "ask", "mcp__mail-x__send": "allow", shell: "ask" };
  const directory = createDataDirectory(t, {
    agents: { coder: { plugins: ["mail"], permissions }, other: { permissions: { "mcp__mail__*": "allow" } } },
    plugins: { mail: {} },
  });
  const store = await openConfigStore(directory);
  t.after(() => store.close());
  await store.removeServer("plugin", "mail");
  assert.deepEqual(store.agents.get("coder")!.permissions, { "mcp__mail-x__send": "allow", shell: "ask" });
  assert.deepEqual([store.agents.get("coder")!.plugins, store.agents.get("other")!.permissions], [[], {}]);
});

test("a plugin is removed from every agent or from none", async (t) => {
  const permissions = { mcp__mail__send: "deny" };
  const directory = createDataDirectory(t, {
    agents: { coder: { plugins: ["mail"], permissions }, other: { plugins: ["mail"] } },
    plugins: { mail: {} },
  });
  const store = await openConfigStore(directory);
  t.after(() => store.close());
  writeFiles(directory, { "agents/other/agent.yaml": "colour: red\n" });
  await store.reload();
  await assert.rejects(store.removeServer("plugin", "mail"), /Correct agents\/other first/);
  assert.deepEqual(
    [store.agents.get("coder")!.plugins, store.agents.get("coder")!.permissions],
    [["mail"], permissions],
  );
  assert.ok(store.plugins.has("mail"));
});

test("a permission rule that can never match is reported", async (t) => {
  const rule = `mcp__mail__${"x".repeat(60)}`;
  const directory = createDataDirectory(t, {
    agents: { coder: { permissions: { [rule]: "deny", "mcp__mail__*": "allow" } } },
  });
  const { app } = await openTestApp(t, directory, () => ({ text: "ok" }));
  assert.deepEqual(
    collectProblems(app)
      .filter(({ message }) => message.includes("longer than the 64"))
      .map(({ path }) => path),
    ["agents/coder/agent.yaml"],
  );
});
