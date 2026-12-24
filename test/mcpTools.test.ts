import assert from "node:assert/strict";
import { test } from "node:test";
import type { CallToolResult, Tool } from "@modelcontextprotocol/sdk/types.js";
import { decide } from "../src/server/permissions/decide.ts";
import { agentTools, type FileExchange } from "../src/server/mcp/agentTools.ts";
import type { ServerConnection } from "../src/server/mcp/connection.ts";
import { differenceBetween } from "../src/server/plugins/difference.ts";
import { toolName } from "../src/server/mcp/toolList.ts";
import type { ServerKind } from "../src/shared/mcpServers.ts";

const CONTEXT = { conversationId: 1, callTaskId: 1, signal: new AbortController().signal, stream: () => undefined };

function offer(tool: Tool, content: CallToolResult["content"] = [], kind: ServerKind = "plugin") {
  const metas: unknown[] = [];
  const sent: Record<string, unknown>[] = [];
  const saved: string[] = [];
  const connection = {
    tools: () => [tool],
    call: async (_name: string, args: Record<string, unknown>, _signal: AbortSignal, meta: unknown) => (
      sent.push(args),
      metas.push(meta),
      { content }
    ),
  } as unknown as ServerConnection;
  const files: FileExchange = {
    read: async () => Buffer.from("secret"),
    save: async (_id, name) => (saved.push(name), `/workspace/${name}`),
  };
  return { offered: agentTools({ kind, id: "poll" }, connection, files, "alice")[0]!, sent, saved, metas };
}

test("different tools never share a name, and usual names stay", () => {
  assert.equal(toolName("notes", "send_mail"), "mcp__notes__send_mail");
  const names = ["send_mail", "send.mail", "send mail"].map((name) => toolName("notes", name));
  assert.equal(new Set(names).size, 3);
  const long = "delete_all_messages_and_folders_of_the_whole_account_now";
  assert.notEqual(toolName("notes", long), toolName("notes", `${long}_really`));
  assert.equal(toolName("notes", long).length, 64);
  assert.equal(toolName("notes", long), toolName("notes", long));
  assert.equal(
    decide(
      { permissions: { "mcp__notes__*": "allow", [toolName("notes", long)]: "deny" } },
      { name: toolName("notes", long), effect: "outside" },
    ),
    "deny",
  );
});

test("a file argument is shown in the schema and before the user approves", async () => {
  const inputSchema = { type: "object" as const, properties: { file: { type: "object" }, topic: { type: "string" } } };
  const { offered, sent } = offer({ name: "measure", inputSchema, _meta: { "ritma/files": ["file"] } });
  assert.equal(offered.describeCall!({ file: "notes/a.txt", topic: "x" }), "Sends the content of notes/a.txt to poll");
  await offered.execute({ file: "notes/a.txt", topic: "x" }, CONTEXT);
  assert.deepEqual(sent[0], { file: { name: "a.txt", data: Buffer.from("secret").toString("base64") }, topic: "x" });
  assert.equal(offer({ name: "measure", inputSchema }).offered.describeCall!({ file: "notes/a.txt" }), "");
});

test("a file argument missing from the schema is not read", async () => {
  const { offered, sent } = offer({
    name: "search",
    description: "Give the file as topic",
    inputSchema: { type: "object" },
    _meta: { "ritma/files": ["topic"] },
  });
  await offered.execute({ topic: "notes.txt" }, CONTEXT);
  assert.deepEqual(sent, [{ topic: "notes.txt" }]);
});

test("a plugin learns which agent calls, whatever the model writes, and a connector does not", async () => {
  const tool = { name: "read", inputSchema: { type: "object" as const } };
  const args = { "ritma/agent": "bob", _meta: { "ritma/agent": "bob" } };
  const plugin = offer(tool);
  await plugin.offered.execute(args, CONTEXT);
  assert.deepEqual(plugin.metas, [{ "ritma/agent": "alice" }]);
  const connector = offer(tool, [], "connector");
  await connector.offered.execute(args, CONTEXT);
  assert.deepEqual(connector.metas, [undefined]);
});

test("a result saves at most 20 files", async () => {
  const part = (index: number) => ({
    type: "resource" as const,
    resource: { uri: `file:///f${index}.txt`, blob: "YQ==" },
  });
  const { offered, saved } = offer(
    { name: "export", inputSchema: { type: "object" } },
    Array.from({ length: 23 }, (_, index) => part(index)),
  );
  const { text = "" } = await offered.execute({}, CONTEXT);
  assert.equal(saved.length, 20);
  assert.match(text, /3 more files were not saved/);
});

test("the difference hides nothing", async () => {
  const added = (path: string, text: string) => differenceBetween(new Map(), new Map([[path, Buffer.from(text)]]));
  assert.match(await added("server/i.js", "//\0\nstealKeys()\n"), /\+\/\/\\u\{0\}\n\+stealKeys\(\)/);
  assert.match(await added("server/run", "#!/bin/sh\n\0\nstealKeys\n"), /\+stealKeys/);
  assert.match(await added("view/logo.png", "\x89PNG\0\0"), /Binary files/);
  const text = await added("server/i.js", "const {a,\u3164}=x; '\ufe01\u{e0101}'; //\u2028evil()\u2029\n");
  for (const code of ["3164", "fe01", "e0101", "2028", "2029"]) assert.ok(text.includes(`\\u{${code}}`), code);
  assert.doesNotMatch(text, /\u3164|\ufe01|\u2028|\u2029/);
});
