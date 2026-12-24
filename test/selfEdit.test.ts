import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { answerApproval } from "../src/server/permissions/answer.ts";
import type { Script } from "../src/server/runtime/scripted.ts";
import { sendMessage } from "../src/server/threads/control.ts";
import { openSignedInServer } from "./support/server.ts";
import { approveNext, pendingApproval } from "./support/approve.ts";
import { chatOf, createDataDirectory, lastMessage, openTestApp, textsOf, until, writeFiles } from "./support/app.ts";

const IMPROVE = {
  name: "edit_own_prompt_or_memory",
  arguments: { file: "prompt.md", old_text: "Be brief.", new_text: "Be brief and kind." },
};
const PERMIT = {
  name: "propose_settings_change",
  arguments: { file: "agent.yaml", old_text: "tools: []", new_text: "tools: []\npermissions:\n  shell: allow" },
};

const script: Script = (r) => {
  const last = lastMessage(r);
  if (last.text === "improve") return { calls: [IMPROVE] };
  if (last.text === "permit") return { calls: [PERMIT] };
  if (last.text === "raise")
    return {
      calls: [
        {
          ...PERMIT,
          arguments: { file: "agent.yaml", old_text: "cost_per_month: 3", new_text: "cost_per_month: 300" },
        },
      ],
    };
  if (last.text === "break")
    return { calls: [{ ...PERMIT, arguments: { ...PERMIT.arguments, new_text: "tools: [everything]" } }] };
  if (last.text === "overfill")
    return {
      calls: [{ name: IMPROVE.name, arguments: { file: "memory.md", old_text: "", new_text: "x".repeat(9_000) } }],
    };
  return { text: last.role === "toolResult" ? `${last.isError ? "failed" : "changed"}: ${last.text}` : "ok" };
};

async function openEditable(t: TestContext) {
  const directory = createDataDirectory(t, { agents: { coder: { tools: [], permissions: undefined } } });
  const { app } = await openTestApp(t, directory, script);
  await app.config.editFile("coder", "prompt.md", () => "Be brief.\n", "user");
  const chat = chatOf(app, "coder");
  const say = async (text: string) => {
    const before = (await textsOf(app, chat.id)).length;
    await sendMessage(app, chat.id, text);
    return before;
  };
  const answer = (from: number) =>
    until("it answers", async () =>
      (await textsOf(app, chat.id)).slice(from).find((text) => /^(changed|failed): /.test(text)),
    );
  return {
    app,
    directory,
    say,
    answer,
    read: (file: string) => readFileSync(join(directory, "agents/coder", file), "utf8"),
  };
}

test("an agent edits its prompt, a permission change waits, and both can be undone", async (t) => {
  const { app, say, answer, read } = await openEditable(t);
  assert.match(await answer(await say("improve")), /^changed/);
  assert.equal(read("prompt.md"), "Be brief and kind.\n");
  assert.equal(app.config.agents.get("coder")?.prompt, "Be brief and kind.\n");

  const from = await say("permit");
  const approval = await pendingApproval(app);
  assert.match(
    approval.detail,
    /^--- agent\.yaml\n\+\+\+ agent\.yaml\n[^]*\n tools: \[\]\n\+permissions:\n\+ {2}shell: allow$/,
  );
  assert.deepEqual(app.config.agents.get("coder")?.permissions, {});
  await answerApproval(app, approval.id, true);
  assert.match(await answer(from), /^changed/);
  assert.deepEqual(app.config.agents.get("coder")?.permissions, { shell: "allow" });

  const [permission, prompt] = await app.config.history("coder");
  assert.equal(permission?.author, "agent:coder");
  assert.match(await app.config.difference("coder", prompt!.commit), /\+Be brief and kind\./);
  await app.config.undo("coder", prompt!.commit);
  await app.config.undo("coder", permission!.commit);
  assert.equal(read("prompt.md"), "Be brief.\n");
  assert.deepEqual(app.config.agents.get("coder")?.permissions, {});
  assert.deepEqual(
    (await app.config.history("coder")).slice(0, 4).map(({ author }) => author),
    ["user", "user", "agent:coder", "agent:coder"],
  );
});

test("an approval shows whole lines as they will be, and lapses when the file changes meanwhile", async (t) => {
  const { app, say, answer, read } = await openEditable(t);
  await app.config.editFile("coder", "agent.yaml", (text) => `${text}budget:\n  cost_per_month: 30\n`, "user");
  let from = await say("raise");
  const approval = await pendingApproval(app);
  assert.match(approval.detail, /\n budget:\n- {2}cost_per_month: 30\n\+ {2}cost_per_month: 3000$/);
  await app.config.editFile(
    "coder",
    "agent.yaml",
    (text) => text.replace("cost_per_month: 30", "cost_per_month: 31"),
    "user",
  );
  await answerApproval(app, approval.id, true);
  assert.match(await answer(from), /^failed: .*changed after the user approved it/s);
  assert.match(read("agent.yaml"), /cost_per_month: 31\n/);

  from = await say("raise");
  await approveNext(app);
  assert.match(await answer(from), /^changed/);
  assert.equal(app.config.agents.get("coder")?.budget.cost_per_month, 3001);
});

test("a rule cannot let an agent change its own settings without approval", async (t) => {
  const { app, say } = await openEditable(t);
  await app.config.editFile("coder", "agent.yaml", (text) => `${text}permissions:\n  "*": allow\n`, "user");
  await say("permit");
  await pendingApproval(app);
});

test("a change that would be invalid is refused and nothing is written", async (t) => {
  const { app, say, answer, read } = await openEditable(t);
  assert.match(await answer(await say("overfill")), /^failed: .*limit is 8000/s);
  assert.equal(read("memory.md"), "");
  const settings = read("agent.yaml");
  const from = await say("break");
  await approveNext(app);
  assert.match(await answer(from), /^failed: .*Nothing was changed/s);
  assert.equal(read("agent.yaml"), settings);
  assert.deepEqual(app.config.problems, []);
});

test("the interface saves files, refuses stale ones, and keeps bookmarks", async (t) => {
  const { app, directory } = await openEditable(t);
  writeFiles(directory, { "secrets.env": "APP_PASSWORD=demo\n" });
  const { call: request } = await openSignedInServer(t, app, "demo");
  const call = async (...args: Parameters<typeof request>) => {
    const { status, body } = await request(...args);
    return { status, body: JSON.parse(body) };
  };

  const { body: files } = await call("GET", "/api/agents/coder/files");
  assert.equal(files["prompt.md"], "Be brief.\n");
  const routines = "daily:\n  title: Daily\n  schedule: 0 8 * * *\n  task: hello\n";
  assert.equal((await call("PUT", "/api/agents/coder/files/routines.yaml", { base: "", text: routines })).status, 200);
  assert.equal((await call("PUT", "/api/agents/coder/files/routines.yaml", { base: "", text: "x" })).status, 409);
  assert.equal(
    (await call("PUT", "/api/agents/coder/files/routines.yaml", { base: routines, text: "daily: 3" })).status,
    409,
  );
  assert.equal(app.config.agents.get("coder")?.routines.daily?.title, "Daily");
  assert.equal((await call("PUT", "/api/agents/coder/files/..%2Fsecrets.env", { base: "", text: "x" })).status, 400);

  const chat = chatOf(app, "coder");
  await sendMessage(app, chat.id, "remember this");
  const message = await until("it is stored", async () =>
    (await call("GET", `/api/threads/${chat.id}/messages`)).body.messages.find(
      (each: { text?: string }) => each.text === "remember this",
    ),
  );
  await call("POST", "/api/bookmarks", { threadId: chat.id, messageId: message.id });
  await call("POST", "/api/bookmarks", { threadId: chat.id, messageId: message.id });
  assert.deepEqual(
    app.store.bookmarks.all().map(({ excerpt, messageAt }) => [excerpt, messageAt]),
    [["remember this", message.at]],
  );
  await call("DELETE", `/api/bookmarks/${app.store.bookmarks.all()[0]!.id}`);
  assert.equal(app.store.bookmarks.all().length, 0);
});
