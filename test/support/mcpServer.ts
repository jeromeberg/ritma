import type { TestContext } from "node:test";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { listen } from "./listen.ts";

export type SentMessages = { url: string; sent: string[]; authorizations: Set<string | undefined> };

export async function startMcpServer(t: TestContext, handle: (text: string) => Promise<string>): Promise<SentMessages> {
  const sent: string[] = [];
  const authorizations = new Set<string | undefined>();
  const origin = await listen(t, async (request, response) => {
    authorizations.add(request.headers.authorization);
    const server = new McpServer({ name: "mail", version: "1.0.0" });
    server.registerTool(
      "send",
      { description: "Send a message", inputSchema: { text: z.string() } },
      async ({ text }) => {
        sent.push(text);
        return { content: [{ type: "text", text: await handle(text) }] };
      },
    );
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    await server.connect(transport);
    await transport.handleRequest(request, response);
  });
  return { url: `${origin}/mcp`, sent, authorizations };
}
