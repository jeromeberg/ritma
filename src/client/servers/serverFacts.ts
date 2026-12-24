import type { McpServer } from "../../shared/mcpServers.ts";

export const listOf = (items: string[]) => new Intl.ListFormat("en").format(items);

export function describeNetwork(server: McpServer | undefined): string {
  if (!server) return "No network";
  if (server.type !== "local") return `Uses the service at ${server.url}`;
  if (server.hosts === "any") return "Can reach the whole internet";
  return server.hosts.length === 0 ? "No network" : `Can reach only ${listOf(server.hosts)}`;
}

export const credentialsOf = (server: McpServer | undefined): Record<string, string> => (server ? (server.type === "local" ? server.env : server.headers) : {});
