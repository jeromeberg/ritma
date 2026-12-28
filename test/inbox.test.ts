import assert from "node:assert/strict";
import { test } from "node:test";
import { countInbox, inboxItems } from "../src/client/inbox/items.ts";
import type { ConnectorSummary } from "../src/shared/connectors.ts";
import type { PluginDraftSummary } from "../src/shared/plugins.ts";
import type { AgentSummary, AppState, Approval, NeedsYou, ServerStatus, ThreadSummary } from "../src/shared/types.ts";
import { createDataDirectory, openTestApp } from "./support/app.ts";

const server = (name: string, status: ServerStatus["status"]): ServerStatus => ({
  name,
  isShared: false,
  status,
  detail: "",
  toolCount: 0,
});
const agent = {
  id: "coder",
  name: "Coder",
  servers: [server("notes", "connected"), server("tracker", "needs_sign_in")],
} as unknown as AgentSummary;
const thread = (id: string, needsYou: NeedsYou | null) =>
  ({ id, agentId: "coder", kind: "work", title: id, needsYou }) as ThreadSummary;
const approval = { id: 7, threadId: "calm", agentId: "coder", tool: "shell" } as Approval;

const connector = (id: string) => ({ id, name: id }) as ConnectorSummary;
const draft = { id: "poll", name: "Poll", agentId: "coder" } as PluginDraftSummary;

const EMPTY: AppState = {
  agents: [],
  plugins: [],
  connectors: [],
  pluginDrafts: [],
  threads: [],
  quickChats: [],
  approvals: [],
  bookmarks: [],
  problems: [],
  memoryLimit: 8_000,
  defaultModel: "scripted/test",
  newAgentTools: [],
  quickChatThinking: { level: "medium", levels: [] },
  timezone: "UTC",
  chatgpt: { status: "not_used", url: null, error: null },
};

const BUSY: AppState = {
  ...EMPTY,
  agents: [agent],
  connectors: [connector("notes"), connector("tracker")],
  pluginDrafts: [draft],
  approvals: [approval],
  threads: [
    thread("calm", null),
    thread("broken", { kind: "error", detail: "no model" }),
    thread("asking", { kind: "question", detail: "Which one?" }),
  ],
  problems: [
    { path: "server", message: "failed" },
    { path: "secrets.env", message: "KEY is not set.", secret: "KEY" },
    { path: "agents/coder/agent.yaml", message: "KEY is not set.", secret: "KEY" },
  ],
  chatgpt: { status: "signed_out", url: null, error: null },
};

test("the inbox is empty when nothing needs you", () => {
  assert.equal(countInbox(EMPTY), 0);
  assert.equal(countInbox({ ...EMPTY, chatgpt: { status: "signed_in", url: null, error: null } }), 0);
});

test("the inbox lists everything that needs you once, most urgent first", () => {
  assert.deepEqual(
    inboxItems(BUSY).map(({ kind }) => kind),
    ["approval", "question", "stopped", "secret", "sign-in", "draft", "chatgpt", "problem"],
  );
  assert.equal(countInbox(BUSY), 8);
  assert.equal(new Set(inboxItems(BUSY).map(({ key }) => key)).size, 8);
});

test("a server error keeps the time it was last seen", async (t) => {
  let time = 1_000;
  const directory = createDataDirectory(t, { agents: { coder: {} } });
  const { app } = await openTestApp(t, directory, () => ({ text: "ok" }), { now: () => time });
  app.reportError("The disk is full");
  time = 2_000;
  app.reportError("The disk is full");
  assert.deepEqual(app.errors(), [{ path: "server", message: "The disk is full", at: 2_000 }]);
});
