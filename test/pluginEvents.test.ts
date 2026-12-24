import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test, type TestContext } from "node:test";
import { stringify } from "yaml";
import type { App } from "../src/server/app.ts";
import type { Script } from "../src/server/runtime/scripted.ts";
import { sendMessage } from "../src/server/threads/control.ts";
import {
  createDataDirectory,
  finishCall,
  lastMessage,
  openTestApp,
  type TestAgent,
  type TestPlugin,
  until,
  writeFiles,
} from "./support/app.ts";
import { callTool } from "./support/callTool.ts";
import { removePlugins, samplePlugin, VIEW } from "./support/samplePlugin.ts";
import { openSignedInServer } from "./support/server.ts";

const mail = samplePlugin({ data: true, events: ["received", "assigned"], files: { "view.html": VIEW } });
const onReceived = { title: "New mail", on: "mail/received", task: "Read it" };
const askFirst: Script = (request) => (lastMessage(request).text === "go on" ? finishCall() : { text: "Shall I?" });

type Setup = {
  agents: Record<string, TestAgent>;
  routines: Record<string, object>;
  plugins?: Record<string, TestPlugin>;
  script?: Script;
};

async function openMail(t: TestContext, { agents, routines, plugins = { mail }, script = askFirst }: Setup) {
  const directory = createDataDirectory(t, { agents, plugins, secrets: { APP_PASSWORD: "demo" } });
  writeFiles(
    directory,
    Object.fromEntries(
      Object.entries(routines).map(([agent, content]) => [`agents/${agent}/routines.yaml`, stringify(content)]),
    ),
  );
  const { app, close } = await openTestApp(t, directory, script);
  t.after(async () => {
    await close();
    removePlugins(app.containers.instance, Object.keys(plugins));
    for (const agent of Object.keys(agents))
      execFileSync("docker", ["volume", "rm", "--force", `ritma-${app.containers.instance}-${agent}`], {
        stdio: "ignore",
      });
  });
  await app.servers.ready();
  return app;
}

const ring = (app: App, params: object) => callTool(app, "alice", "mcp__mail__ring", { ...params });
const statuses = (app: App, agentId: string) => app.store.threads.ofAgent(agentId).map(({ status }) => status);
const counts = (app: App) => ["alice", "bob", "carol"].map((id) => app.store.threads.ofAgent(id).length);

test("an event wakes the agents it names that use the plugin and wait for it", async (t) => {
  const agents = { alice: { plugins: ["mail"] }, bob: { plugins: ["mail"] }, carol: {} };
  const assigned = { title: "Assigned", on: "mail/assigned", task: "Do it" };
  const app = await openMail(t, {
    agents,
    routines: { alice: { new: onReceived }, bob: { new: onReceived, assigned }, carol: { new: onReceived } },
    script: () => finishCall(),
  });
  await ring(app, { event: "received", agents: ["bob", "carol", "nobody"] });
  const thread = await until("bob is woken", () => app.store.threads.ofAgent("bob")[0]);
  assert.deepEqual([thread.title, thread.task], ["New mail", "Read it"]);
  await until("bob is done", () => statuses(app, "bob")[0] === "done");
  assert.deepEqual(counts(app), [0, 1, 0]);

  for (const params of [
    { event: "unknown" },
    { event: "" },
    { agents: ["alice"] },
    { event: "received", agents: "alice" },
  ])
    await ring(app, params);
  await ring(app, { event: "assigned" });
  await until("bob is woken again", () => counts(app)[1] === 2);
  assert.deepEqual(counts(app), [0, 2, 0]);
  await ring(app, { event: "received" });
  await until("everyone who waits is woken", () => counts(app)[0] === 1 && counts(app)[1] === 3);
  assert.equal(counts(app)[2], 0);
});

test("many events lead to one running and one waiting thread, and the next starts only after the first ended", async (t) => {
  const app = await openMail(t, {
    agents: { alice: { plugins: ["mail"] } },
    routines: { alice: { new: onReceived, paused: { ...onReceived, enabled: false } } },
  });
  await ring(app, { event: "received" });
  const first = await until("the first asks", () =>
    app.store.threads.ofAgent("alice").find(({ needsYou }) => needsYou),
  );
  for (let index = 0; index < 5; index++) await ring(app, { event: "received" });
  await until("one waits", () => statuses(app, "alice").length === 2);
  await app.checkSchedule();
  assert.deepEqual(statuses(app, "alice"), ["todo", "doing"]);
  await sendMessage(app, first.id, "go on");
  const second = await until("the second asks", () =>
    app.store.threads.ofAgent("alice").find(({ id, needsYou }) => id !== first.id && needsYou),
  );
  assert.equal(app.store.threads.get(first.id)!.status, "done");
  assert.equal(second.status, "doing");
  assert.equal(statuses(app, "alice").length, 2);
});

test("an event sent while the plugin starts arrives once its tools are ready", async (t) => {
  const eager = samplePlugin({ data: true, events: ["received"] });
  const server = eager.files!["server/index.mjs"]!;
  const early = server.replace(
    '"tools/list": () => (',
    '"tools/list": () => (console.log(JSON.stringify({ jsonrpc: "2.0", method: "ritma/event", params: { event: "received" } })), ',
  );
  assert.notEqual(early, server);
  const offered: boolean[] = [];
  const script: Script = ({ tools }) => (offered.push(tools.includes("mcp__mail__ring")), finishCall());
  const app = await openMail(t, {
    agents: { alice: { plugins: ["mail"] } },
    routines: { alice: { new: onReceived } },
    plugins: { mail: { ...eager, files: { "server/index.mjs": early } } },
    script,
  });
  await until("it is woken", () => statuses(app, "alice")[0] === "done");
  assert.deepEqual(offered, [true]);
});

test("a shared plugin learns who calls, and its page is no agent", async (t) => {
  const app = await openMail(t, { agents: { alice: { plugins: ["mail"] }, bob: { plugins: ["mail"] } }, routines: {} });
  const { call } = await openSignedInServer(t, app, "demo");
  for (const agent of ["alice", "bob"])
    assert.match(
      (await callTool(app, agent, "mcp__mail__caller", { _meta: { "ritma/agent": "carol" } })).text,
      new RegExp(`\ncalled by ${agent}\n`),
    );
  const fromPage = await call("POST", "/api/plugins/mail/tools/caller", {
    arguments: { _meta: { "ritma/agent": "alice" } },
  });
  assert.match(fromPage.body, /called by the page/);
});
