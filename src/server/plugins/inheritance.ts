import type { PluginInheritance, PluginManifest } from "../../shared/plugins.ts";
import type { App } from "../app.ts";
import { reachesServer } from "../config/serverRules.ts";
import { secretNamesOf } from "../mcp/transport.ts";

export async function inheritanceOf(app: App, id: string, { server }: PluginManifest): Promise<PluginInheritance> {
  const keys = server ? secretNamesOf(server).filter((name) => app.secrets.get(name) !== undefined) : [];
  const agents = [...app.config.agents.values()].filter(
    ({ plugins, permissions }) =>
      plugins.includes(id) || Object.keys(permissions).some((rule) => reachesServer(id, rule)),
  );
  return {
    hasData: await app.containers.mcpServers.hasData(id),
    keys: [...new Set(keys)],
    agents: agents.map((agent) => agent.id),
  };
}
