import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { openConfigStore } from "../src/server/config/store.ts";
import { agentYaml, createDataDirectory, until, writeFiles } from "./support/app.ts";

const git = (directory: string, ...args: string[]) =>
  execFileSync("git", args, { cwd: directory, encoding: "utf8" }).trim();

test("valid edits apply and are committed; invalid ones keep the last valid version", async (t) => {
  const directory = createDataDirectory(t, { agents: { coder: { description: "one" } }, secrets: { KEY: "value" } });
  const store = await openConfigStore(directory);
  t.after(() => store.close());
  assert.equal(store.agents.get("coder")?.description, "one");

  writeFiles(directory, { "agents/coder/agent.yaml": agentYaml({ description: "two" }) });
  await until("the edit applies", () => store.agents.get("coder")?.description === "two");
  await until("it is committed", () => git(directory, "log", "--format=%an") === "user\nuser");

  writeFiles(directory, { "agents/coder/agent.yaml": agentYaml({ description: "three", colour: "red" }) });
  const problem = await until("the error shows", () => store.problems[0]);
  assert.equal(problem.path, "agents/coder");
  assert.match(problem.message, /colour/);
  assert.equal(store.agents.get("coder")?.description, "two");
  await store.close();

  const reopened = await openConfigStore(directory);
  t.after(() => reopened.close());
  assert.equal(reopened.agents.get("coder")?.description, "two");
  assert.equal(reopened.problems.length, 1);
  assert.deepEqual(git(directory, "ls-files").split("\n"), [
    ".gitignore",
    "agents/coder/agent.yaml",
    "agents/coder/memory.md",
    "agents/coder/prompt.md",
    "config.yaml",
  ]);
});

test("closing waits until a running edit is committed", async (t) => {
  const directory = createDataDirectory(t, { agents: { coder: {} } });
  const store = await openConfigStore(directory);
  const edit = store.editFile("coder", "prompt.md", () => "new", "user");
  await store.close();
  assert.match(git(directory, "log", "--format=%s"), /^Edit prompt\.md of coder$/m);
  await edit;
});

test("a memory over its limit is refused", async (t) => {
  const directory = createDataDirectory(t, {
    agents: { coder: { memory: "short" } },
    config: { limits: { memory_characters: 10 } },
  });
  const store = await openConfigStore(directory);
  t.after(() => store.close());
  writeFiles(directory, { "agents/coder/memory.md": "much too long for this" });
  await until("the error shows", () => store.problems.length === 1);
  assert.equal(store.agents.get("coder")?.memory, "short");
});
