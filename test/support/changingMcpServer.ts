import { randomUUID } from "node:crypto";
import { type ServerResponse } from "node:http";
import type { TestContext } from "node:test";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { listen } from "./listen.ts";

function createToolServer() {
  const server = new McpServer({ name: "changing", version: "1.0.0" });
  const addTool = (name: string) =>
    void server.registerTool(name, { description: name }, async () => ({ content: [{ type: "text", text: name }] }));
  addTool("first");
  return { server, addTool };
}

export async function startChangingServer(t: TestContext) {
  const { server, addTool } = createToolServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: randomUUID });
  await server.connect(transport);
  const origin = await listen(t, (request, response) => void transport.handleRequest(request, response));
  return { url: `${origin}/mcp`, addTool };
}

export async function startSseServer(t: TestContext) {
  const { server } = createToolServer();
  let transport: SSEServerTransport | undefined;
  const open = async (response: ServerResponse) => {
    transport = new SSEServerTransport("/messages", response);
    await server.connect(transport);
  };
  const origin = await listen(
    t,
    (request, response) =>
      void (request.method === "GET" ? open(response) : transport?.handlePostMessage(request, response)),
  );
  return { url: `${origin}/sse` };
}
