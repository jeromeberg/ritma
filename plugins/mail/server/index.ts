import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { MAX_MESSAGE_BYTES } from "../shared/limits.ts";
import { registerAgentTools } from "./agentTools.ts";
import { openPostOffice } from "./postOffice.ts";
import { registerScreenTools } from "./screenTools.ts";

const server = new McpServer({ name: "mail", version: "1.0.0" });
const transport = new StdioServerTransport(undefined, undefined, { maxBufferSize: MAX_MESSAGE_BYTES });
const office = openPostOffice(
  "/data",
  (event, agents) => void transport.send({ jsonrpc: "2.0", method: "ritma/event", params: { event, agents } }),
);

function stop(): void {
  office.stop();
  process.exit(0);
}

registerAgentTools(server, office);
registerScreenTools(server, office);
process.stdin.on("end", stop);
process.on("SIGTERM", stop);
server.server.oninitialized = office.start;
await server.connect(transport);
