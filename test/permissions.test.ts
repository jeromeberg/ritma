import assert from "node:assert/strict";
import { test } from "node:test";
import { describeState } from "../src/server/http/state.ts";
import { alwaysAllow } from "../src/server/permissions/alwaysAllow.ts";
import { answerApproval } from "../src/server/permissions/answer.ts";
import { allowEverything, allowsEverything, stopAllowingEverything } from "../src/client/agent/everythingRules.ts";
import { decide } from "../src/server/permissions/decide.ts";
import type { Script } from "../src/server/runtime/scripted.ts";
import { createThread } from "../src/server/threads/create.ts";
import { createDataDirectory, finishCall, openTestApp, toolResults, until } from "./support/app.ts";
import { startMcpServer } from "./support/mcpServer.ts";
import { SEND_TOOL } from "./support/scripts.ts";

const sendTwice: Script = (r) => {
  const results = toolResults(r);
  if (results.length === 2)
    return finishCall(results.map((result) => (result.isError ? "refused" : "sent")).join(", "));
  return { calls: [{ name: SEND_TOOL, arguments: { text: "same text" } }] };
};

async function startSending(t: Parameters<typeof createDataDirectory>[0], permissions: Record<string, string>) {
  const mail = await startMcpServer(t, async () => "sent");
  const connectors = {
    mail: { server: { type: "http", url: mail.url, headers: { Authorization: "CONNECTOR_MAIL__AUTHORIZATION" } } },
  };
  const directory = createDataDirectory(t, {
    agents: { mailer: { connectors: ["mail"], permissions } },
    connectors,
    secrets: { CONNECTOR_MAIL__AUTHORIZATION: "Bearer secret" },
  });
  const { app } = await openTestApp(t, directory, sendTwice);
  const { id } = createThread(app, { agentId: "mailer", title: "", task: "send", model: null, createdByThread: null });
  return { app, id, mail };
}

test("the most specific rule wins; outside effects ask by default", () => {
  const permissions = { "mcp__mail__*": "allow", mcp__mail__send: "deny" } as const;
  assert.equal(decide({ permissions }, { name: "mcp__mail__send", effect: "outside" }), "deny");
  assert.equal(decide({ permissions }, { name: "mcp__mail__read", effect: "outside" }), "allow");
  assert.equal(decide({ permissions: {} }, { name: "mcp__mail__read", effect: "outside" }), "ask");
  assert.equal(decide({ permissions: {} }, { name: "shell", effect: "workspace" }), "allow");
});

test("a call denied by configuration never runs", async (t) => {
  const { app, id, mail } = await startSending(t, { "mcp__*": "deny" });
  const done = await until("it is done", () => app.store.threads.get(id)?.report);
  assert.equal(done.result, "refused, refused");
  assert.deepEqual(mail.sent, []);
});

test("an approval covers one call; an identical second call asks again", async (t) => {
  const { app, id, mail } = await startSending(t, {});
  const first = await until("the first approval", () => app.store.approvals.pending()[0]);
  assert.deepEqual(first.arguments, { text: "same text" });
  assert.equal(describeState(app).approvals[0]!.source, "connector mail");
  assert.deepEqual(mail.sent, []);
  await answerApproval(app, first.id, true);
  const second = await until("the second approval", () =>
    app.store.approvals.pending().find((each) => each.id !== first.id),
  );
  assert.deepEqual(mail.sent, ["same text"]);
  await answerApproval(app, second.id, false);
  const report = await until("it is done", () => app.store.threads.get(id)?.report);
  assert.equal(report.result, "sent, refused");
  assert.deepEqual(mail.sent, ["same text"]);
  assert.ok(mail.authorizations.has("Bearer secret"));
  await assert.rejects(answerApproval(app, second.id, true), /already answered/);
});

test("always allow writes a rule for that tool, and later calls do not ask", async (t) => {
  const { app, id, mail } = await startSending(t, { "mcp__mail__*": "ask" });
  const { id: approvalId } = await until("the approval", () => app.store.approvals.pending()[0]);
  assert.equal(describeState(app).approvals[0]!.canAlwaysAllow, true);
  await alwaysAllow(app, approvalId);
  const report = await until("it is done", () => app.store.threads.get(id)?.report);
  assert.equal(report.result, "sent, sent");
  assert.deepEqual(mail.sent, ["same text", "same text"]);
  assert.deepEqual(app.config.agents.get("mailer")?.permissions, { "mcp__mail__*": "ask", [SEND_TOOL]: "allow" });
  await assert.rejects(alwaysAllow(app, approvalId), /already answered/);
});

test("a tool that always asks cannot be always allowed", async (t) => {
  const directory = createDataDirectory(t, { agents: { coder: {} } });
  const script: Script = (r) =>
    toolResults(r).length > 0
      ? finishCall()
      : { calls: [{ name: "save_routine", arguments: { title: "A", task: "b", time: "08:00" } }] };
  const { app } = await openTestApp(t, directory, script);
  createThread(app, { agentId: "coder", title: "", task: "plan", model: null, createdByThread: null });
  const approval = await until("the approval", () => app.store.approvals.pending()[0]);
  assert.equal(describeState(app).approvals[0]!.canAlwaysAllow, false);
  await assert.rejects(alwaysAllow(app, approval.id), /asks every time/);
  assert.equal(app.store.approvals.get(approval.id)?.status, "pending");
  assert.deepEqual(app.config.agents.get("coder")?.permissions, {});
});

test("allowing everything keeps my rules and asks for tools that delete, remove or send", () => {
  const tools = ["mcp__calendar__delete_event", "mcp__calendar__change_event", "mcp__mail__send_message"];
  const rules = allowEverything({ mcp__mail__send_message: "deny", shell: "ask" }, tools);
  assert.deepEqual(rules, {
    mcp__calendar__delete_event: "ask",
    mcp__mail__send_message: "deny",
    shell: "ask",
    "*": "allow",
  });
  assert.equal(allowsEverything(rules), true);
  assert.equal(decide({ permissions: rules }, { name: "mcp__calendar__change_event", effect: "outside" }), "allow");
  assert.equal(decide({ permissions: rules }, { name: "mcp__calendar__delete_event", effect: "outside" }), "ask");
  assert.equal("*" in stopAllowingEverything(rules), false);
});
