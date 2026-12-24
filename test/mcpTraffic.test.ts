import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { test, type TestContext } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { ServerHost } from "../src/server/mcp/transport.ts";
import { openTransport } from "../src/server/mcp/transport.ts";
import { stdioTransport } from "../src/server/mcp/stdioTransport.ts";
import { listAllTools } from "../src/server/mcp/toolList.ts";
import { until } from "./support/app.ts";
import { listen } from "./support/listen.ts";

const INITIALIZED = `{ jsonrpc: "2.0", id: message.id, result: { protocolVersion: message.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "flood", version: "1" } } }`;
const PING = JSON.stringify({ jsonrpc: "2.0", id: "a".repeat(200), method: "ping" });

const NOTICE = JSON.stringify({
  jsonrpc: "2.0",
  method: "notifications/message",
  params: { level: "info", data: "a".repeat(200) },
});

const afterInitialize = (work: string) => `
process.stdin.once("data", (line) => {
  const message = JSON.parse(line);
  process.stdin.pause();
  process.stdout.write(JSON.stringify(${INITIALIZED}) + "\\n");
  ${work}
});
setInterval(() => undefined, 1000);`;

async function connectTo(t: TestContext, script: string) {
  const transport = stdioTransport(() => spawn(process.execPath, ["-e", script], { stdio: ["pipe", "pipe", "pipe"] }));
  const client = new Client({ name: "test", version: "1" });
  t.after(() => client.close());
  let isClosed = false;
  client.onclose = () => (isClosed = true);
  await client.connect(transport);
  return { client, transport, isClosed: () => isClosed };
}

test("a plugin that sends without end is disconnected", async (t) => {
  const flood = afterInitialize(
    `const chunk = ${JSON.stringify(`${NOTICE}\n`)}.repeat(300); const send = () => process.stdout.write(chunk, send); send();`,
  );
  const { transport, isClosed } = await connectTo(t, flood);
  await until("it is disconnected", isClosed, 8_000);
  assert.match(transport.errorOutput(), /sent too much at once/);
});

test("a plugin that never reads its answers is disconnected", async (t) => {
  const { transport, isClosed } = await connectTo(
    t,
    afterInitialize(`process.stdout.write(${JSON.stringify(`${PING}\n`)}.repeat(3000));`),
  );
  await until("it is disconnected", isClosed, 8_000);
  assert.match(transport.errorOutput(), /does not read/);
});

test("a plugin that ignores what it is sent cannot make the queue grow", async (t) => {
  const { client, transport, isClosed } = await connectTo(t, afterInitialize(""));
  const text = "x".repeat(15 * 1024 * 1024);
  const calls = Array.from({ length: 5 }, () =>
    client.callTool({ name: "store", arguments: { text } }).catch(() => undefined),
  );
  await until("it is disconnected", isClosed, 8_000);
  await Promise.all(calls);
  assert.match(transport.errorOutput(), /does not read/);
});

async function remoteTransport(t: TestContext, type: string, body: (write: (text: string) => boolean) => void) {
  const url = await listen(t, (request, response) => {
    request.resume();
    if (request.method === "DELETE") return void response.end();
    response.writeHead(200, { "content-type": type });
    response.on("error", () => undefined);
    body((text) => !response.destroyed && response.write(text));
    if (type === "application/json") response.end();
  });
  const secrets = { get: () => undefined };
  const signIns = { get: () => undefined } as unknown as ServerHost["signIns"];
  const opened = await openTransport(
    { kind: "connector", id: "remote", name: "Remote", server: { type: "http", url, headers: {} } },
    { owner: "coder", secrets, signIns } as unknown as ServerHost,
  );
  let isClosed = false;
  opened.transport.onclose = () => (isClosed = true);
  await opened.transport.start();
  const send = () => opened.transport.send({ jsonrpc: "2.0", id: 1, method: "ping" }).catch(() => undefined);
  return { ...opened, send, isClosed: () => isClosed };
}

test("a remote service cannot send an answer or event without end", async (t) => {
  const megabyte = "x".repeat(1024 * 1024);
  for (const type of ["application/json", "text/event-stream"]) {
    const { send, errorOutput, isClosed } = await remoteTransport(t, type, (write) => {
      write(type === "application/json" ? '"' : "data: ");
      for (let sent = 0; sent < 25; sent += 1) write(megabyte);
    });
    void send();
    await until(`${type} is refused`, isClosed, 8_000);
    assert.match(errorOutput(), /more than 20 MB in one answer/);
  }
});

test("a remote service cannot send messages without end", async (t) => {
  const { send, errorOutput, isClosed } = await remoteTransport(t, "application/json", (write) =>
    write(`[${Array.from({ length: 12_000 }, () => PING).join(",")}]`),
  );
  void send();
  await until("it is refused", isClosed, 8_000);
  assert.match(errorOutput(), /sent too much at once/);
});

test("lists of tools are limited", async () => {
  const tool = (name: string, description = "") => ({ name, description, inputSchema: { type: "object" as const } });
  const listing = (tools: ReturnType<typeof tool>[]) =>
    listAllTools("poll", { listTools: async () => ({ tools }) } as unknown as Client);
  assert.equal((await listing(Array.from({ length: 200 }, (_, index) => tool(`t${index}`)))).length, 200);
  await assert.rejects(listing(Array.from({ length: 201 }, (_, index) => tool(`t${index}`))), /more than 200 tools/);
  await assert.rejects(
    listing(Array.from({ length: 150 }, (_, index) => tool(`t${index}`, "x".repeat(9_000)))),
    /too long/,
  );
  const [long] = await listing([tool("a", "x".repeat(1_000_000))]);
  assert.ok(long!.description!.length < 10_100);
});
