import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { openConfigStore } from "../src/server/config/store.ts";
import type { Script } from "../src/server/runtime/scripted.ts";
import { sendMessage } from "../src/server/threads/control.ts";
import { chatOf, createDataDirectory, lastMessage, openTestApp, textsOf, until, writeFiles } from "./support/app.ts";
import { openSignedInServer } from "./support/server.ts";

const RELEASE = "---\nname: Release\ndescription: How to publish a version\n---\n\nRun the tests first.\n";

test("skill files load, fall back when invalid, and are versioned and undone", async (t) => {
  const directory = createDataDirectory(t, { agents: { coder: {} } });
  writeFiles(directory, {
    "agents/coder/skills/release.md": RELEASE,
    "agents/coder/skills/plain.md": "# Tidy up\n\nRemove old files.",
  });
  const store = await openConfigStore(directory);
  t.after(() => store.close());
  const skills = () => store.agents.get("coder")!.skills;
  assert.deepEqual(skills(), {
    plain: { description: "Tidy up", instructions: "# Tidy up\n\nRemove old files." },
    release: { description: "How to publish a version", instructions: "Run the tests first." },
  });

  writeFiles(directory, { "agents/coder/skills/release.md": "---\ndescription: [broken\n---\n" });
  await store.reload();
  assert.match(store.problems[0]!.message, /skills\/release\.md/);
  assert.equal(skills().release?.description, "How to publish a version");
  const reopened = await openConfigStore(directory);
  assert.equal(reopened.agents.get("coder")?.skills.release?.description, "How to publish a version");
  await reopened.close();

  writeFiles(directory, { "agents/coder/skills/release.md": RELEASE });
  rmSync(join(directory, "agents/coder/skills/plain.md"));
  await until("the deletion applies", () => skills().plain === undefined && store.problems.length === 0);
  await store.reload();
  const [deletion] = await store.history("coder");
  assert.match(await store.difference("coder", deletion!.commit), /-Remove old files/);
  await store.undo("coder", deletion!.commit);
  assert.equal(skills().plain?.description, "Tidy up");

  await store.editFile("coder", "skills/new.md", () => "Something new", "user");
  const [creation] = await store.history("coder");
  await store.undo("coder", creation!.commit);
  assert.equal(existsSync(join(directory, "agents/coder/skills/new.md")), false);
  await assert.rejects(
    store.editFile("coder", "skills/big.md", () => "x".repeat(40_001), "user"),
    /limit is 40000/,
  );
  assert.equal(existsSync(join(directory, "agents/coder/skills/big.md")), false);
});

test("an agent sees its skills, reads one, and saves and deletes its own", async (t) => {
  let system = "";
  const script: Script = (r) => {
    system = r.system;
    const last = lastMessage(r);
    if (last.role === "toolResult") return { text: `got: ${last.text}` };
    if (last.text === "read") return { calls: [{ name: "read_skill", arguments: { id: "release" } }] };
    if (last.text === "save")
      return {
        calls: [
          { name: "save_skill", arguments: { id: "greet", description: "How to: greet", instructions: "Say hello." } },
        ],
      };
    return { calls: [{ name: "delete_skill", arguments: { id: "greet" } }] };
  };
  const directory = createDataDirectory(t, { agents: { coder: {}, other: {} } });
  writeFiles(directory, { "agents/coder/skills/release.md": RELEASE });
  const { app } = await openTestApp(t, directory, script);
  const chat = chatOf(app, "coder");
  const ask = async (text: string, answer: RegExp) => {
    await sendMessage(app, chat.id, text);
    await until(`it answers ${answer}`, async () => (await textsOf(app, chat.id)).some((each) => answer.test(each)));
  };
  await ask("read", /^got: Run the tests first/);
  assert.match(system, /- release: How to publish a version/);
  await ask("save", /^got: .*greet was saved/);
  assert.deepEqual(app.config.agents.get("coder")?.skills.greet, {
    description: "How to: greet",
    instructions: "Say hello.",
  });
  assert.deepEqual(app.config.agents.get("other")?.skills, {});
  await ask("delete", /^got: .*greet was deleted/);
  assert.equal(app.config.agents.get("coder")?.skills.greet, undefined);
  assert.deepEqual(
    (await app.config.history("coder")).slice(0, 2).map(({ author }) => author),
    ["agent:coder", "agent:coder"],
  );
});

test("skills are edited in the interface", async (t) => {
  const directory = createDataDirectory(t, { agents: { coder: {} }, secrets: { APP_PASSWORD: "demo" } });
  const { app } = await openTestApp(t, directory, () => ({ text: "ok" }));
  const { call } = await openSignedInServer(t, app, "demo");
  const url = "/api/agents/coder/skills/release";
  assert.equal((await call("GET", url)).status, 409);
  assert.equal((await call("PUT", url, { base: "", text: RELEASE })).status, 200);
  assert.equal((await call("PUT", url, { base: "", text: "again" })).status, 409);
  assert.equal(JSON.parse((await call("GET", url)).body).text, RELEASE);
  assert.equal(readFileSync(join(directory, "agents/coder/skills/release.md"), "utf8"), RELEASE);
  assert.equal((await call("PUT", "/api/agents/coder/skills/..%2Fagent", { base: "", text: "x" })).status, 400);
  assert.equal((await call("DELETE", url)).status, 200);
  assert.equal((await call("DELETE", url)).status, 409);
});

test("a file that is not named like a skill is reported and does not block the agent", async (t) => {
  const directory = createDataDirectory(t, { agents: { coder: {} } });
  writeFiles(directory, {
    "agents/coder/skills/README.md": "About these skills",
    "agents/coder/skills/release.md": "Run the tests.",
  });
  const { app } = await openTestApp(t, directory, () => ({ text: "ok" }));
  assert.deepEqual(Object.keys(app.config.agents.get("coder")!.skills), ["release"]);
  assert.deepEqual(
    app.config.problems.map(({ path }) => path),
    ["agents/coder/skills/README.md"],
  );
  await app.config.editFile("coder", "prompt.md", () => "New prompt", "user");
  assert.equal(app.config.agents.get("coder")?.prompt, "New prompt");
});
