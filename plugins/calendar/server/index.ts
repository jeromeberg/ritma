import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerAgentTools } from "./agentTools.ts";
import { openPlanner } from "./planner.ts";
import { registerScreenTools } from "./screenTools.ts";

const server = new McpServer({ name: "calendar", version: "1.0.0" });
const planner = openPlanner("/data");
registerAgentTools(server, planner);
registerScreenTools(server, planner);
process.stdin.on("end", () => process.exit(0));
await server.connect(new StdioServerTransport());
