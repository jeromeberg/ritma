import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { SCRIPTED_MODEL, type Script } from "../src/server/runtime/scripted.ts";
import { sendMessage } from "../src/server/threads/control.ts";
import { approveNext } from "./support/approve.ts";
import { chatOf, createDataDirectory, lastMessage, openTestApp, textsOf, until } from "./support/app.ts";

const ALLOW_ALL = { permissions: { "*": "allow" } };
const TOOLS = [
  "list_configuration",
  "read_configuration",
  "read_agent_memory",
  "change_configuration",
  "delete_agent_skill",
  "create_agent",
];

const script: Script = (r) => {
  const last = lastMessage(r);
  if (last.role === "toolResult") return { text: `${last.isError ? "failed" : "result"}: ${last.text}` };
  const [name = "", ...rest] = last.text.split(" ");
  return { calls: [{ name, arguments: JSON.parse(rest.join(" ")) }] };
};

async function openConfigurable(t: TestContext) {
  const directory = createDataDirectory(t, {
    agents: { ritma: ALLOW_ALL, coder: { ...ALLOW_ALL, memory: "private fact", prompt: "Write code." } },
    secrets: { APP_PASSWORD: "hidden" },
  });
  const { app } = await openTestApp(t, directory, script);
  const chat = chatOf(app, "ritma");
  const use = async (tool: string, args: object) => {
    const before = (await textsOf(app, chat.id)).length;
    await sendMessage(app, chat.id, `${tool} ${JSON.stringify(args)}`);
    return () =>
      until(`${tool} answers`, async () =>
        (await textsOf(app, chat.id)).slice(before).find((text) => /^(result|failed): /.test(text)),
      );
  };
  return { app, use };
}

test("only the orchestrator's chat can configure the application", async (t) => {
  const { app } = await openConfigurable(t);
  for (const tool of TOOLS) {
    assert.ok(app.runtime.toolIn("agent:ritma:chat", tool), tool);
    for (const toolset of ["agent:ritma:work", "agent:coder:chat", "agent:coder:work"])
      assert.equal(app.runtime.toolIn(toolset, tool), undefined);
  }
});

test("reading stays inside the configuration, and another agent's memory asks first", async (t) => {
  const { app, use } = await openConfigurable(t);
  const listed = await (await use("list_configuration", {}))();
  assert.match(listed, /config\.yaml\n[^]*agents\/coder\/routines\.yaml/);
  assert.match(await (await use("read_configuration", { path: "agents/coder/prompt.md" }))(), /Write code/);
  for (const path of [
    "secrets.env",
    "state/ritma.sqlite",
    "agents/coder/../../secrets.env",
    "agents/coder/skills/../../../secrets.env",
    "agents/nobody/agent.yaml",
    "/etc/passwd",
    "agents/coder/memory.md",
  ]) {
    const answer = await (await use("read_configuration", { path }))();
    assert.match(answer, /^failed: /, path);
    assert.doesNotMatch(answer, /private fact|hidden/);
  }
  const answer = await use("read_agent_memory", { agent: "coder" });
  assert.equal((await approveNext(app)).tool, "read_agent_memory");
  assert.match(await answer(), /private fact/);
});

test("changes wait for approval even when every tool is allowed, and name their author", async (t) => {
  const { app, use } = await openConfigurable(t);
  const change = await use("change_configuration", {
    path: "agents/coder/skills/release.md",
    old_text: "",
    new_text: "Run the tests.",
  });
  assert.match((await approveNext(app)).detail, /^--- agents\/coder\/skills\/release\.md\n[^]*\n\+Run the tests\.$/);
  assert.match(await change(), /^result/);
  assert.equal(app.config.agents.get("coder")?.skills.release?.instructions, "Run the tests.");
  assert.equal((await app.config.history("coder"))[0]?.author, "agent:ritma");

  const remove = await use("delete_agent_skill", { path: "agents/coder/skills/release.md" });
  await approveNext(app);
  await remove();
  assert.deepEqual(app.config.agents.get("coder")?.skills, {});

  const global = await use("change_configuration", { path: "config.yaml", old_text: "{}", new_text: "timezone: UTC" });
  await approveNext(app);
  assert.match(await global(), /^result/);
  assert.equal(app.config.global.timezone, "UTC");

  const secrets = await use("change_configuration", { path: "secrets.env", old_text: "", new_text: "APP_PASSWORD=x" });
  await approveNext(app);
  assert.match(await secrets(), /^failed/);
  assert.equal(app.secrets.get("APP_PASSWORD"), "hidden");

  const create = await use("create_agent", { name: "Research", model: SCRIPTED_MODEL });
  assert.equal(app.config.agents.has("research"), false);
  await approveNext(app);
  assert.match(await create(), /Created the agent research/);
  assert.ok(chatOf(app, "research"));
});
