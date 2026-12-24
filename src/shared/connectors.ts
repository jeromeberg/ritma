import type { AgentIcon } from "./agents.ts";
import type { McpServer } from "./mcpServers.ts";

export type ConnectorSettings = { name: string; description: string; icon: AgentIcon; server: McpServer };
export type Connector = ConnectorSettings & { enabled: boolean };
export type ConnectorSummary = Connector & { id: string };
