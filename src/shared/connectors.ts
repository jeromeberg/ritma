import type { IconId } from "./icons.ts";
import type { McpServer } from "./mcpServers.ts";

export type ConnectorSettings = { name: string; description: string; icon: IconId; server: McpServer };
export type Connector = ConnectorSettings & { enabled: boolean };
export type ConnectorSummary = Connector & { id: string };
