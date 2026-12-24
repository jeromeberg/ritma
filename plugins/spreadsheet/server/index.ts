import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerAgentTools } from "./agentTools.ts";
import { Library } from "./library.ts";
import { MAX_MESSAGE_BYTES } from "../shared/limits.ts";
import { registerScreenTools } from "./screenTools.ts";
import { Workbooks } from "./workbooks.ts";

const library = new Library(process.env.SPREADSHEET_FOLDER ?? "/data");
const workbooks = new Workbooks(library);
const server = new McpServer({ name: "spreadsheet", version: "1.0.0" });

function stop(): void {
  workbooks.finishCopies();
  process.exit(0);
}

registerAgentTools(server, library, workbooks);
registerScreenTools(server, library, workbooks);
process.stdin.on("end", stop);
process.on("SIGTERM", stop);
await server.connect(new StdioServerTransport(undefined, undefined, { maxBufferSize: MAX_MESSAGE_BYTES }));
workbooks.refreshOldCopies();
