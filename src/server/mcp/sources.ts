import { LIST_OF, type McpServer, type ServerKind, YOU } from "../../shared/mcpServers.ts";
import type { PluginConfig } from "../config/plugin.ts";
import type { AgentConfig } from "../config/schema.ts";
import type { ConfigStore } from "../config/store.ts";
import { UserError } from "../errors.ts";
import { isEnabled } from "../plugins/usage.ts";

export type ServerSource = { kind: ServerKind; id: string; name: string; server: McpServer; plugin?: PluginConfig };

export const pluginSource = (plugin: PluginConfig, server: McpServer): ServerSource => ({
  kind: "plugin",
  id: plugin.id,
  name: plugin.manifest.name,
  server,
  plugin,
});

export function sourcesOf({ plugins, global }: ConfigStore): ServerSource[] {
  const fromPlugins = [...plugins.values()].flatMap((plugin) =>
    plugin.manifest.server ? [pluginSource(plugin, plugin.manifest.server)] : [],
  );
  const fromConnectors = Object.entries(global.connectors).map(([id, { name, server }]): ServerSource => ({
    kind: "connector",
    id,
    name,
    server,
  }));
  return [...fromPlugins, ...fromConnectors];
}

export const isShared = ({ plugin }: ServerSource): boolean => plugin?.manifest.data ?? false;

const isTurnedOn = (config: ConfigStore, { kind, id }: ServerSource) =>
  kind === "plugin" ? isEnabled(config, id) : config.global.connectors[id]?.enabled === true;

export const isUsedBy = (agent: AgentConfig, { kind, id }: ServerSource): boolean => agent[LIST_OF[kind]].includes(id);

export const agentsUsing = (config: ConfigStore, source: ServerSource): string[] =>
  [...config.agents.values()].filter((agent) => isUsedBy(agent, source)).map(({ id }) => id);

export const sourcesFor = (config: ConfigStore, agent: AgentConfig): ServerSource[] =>
  sourcesOf(config).filter((source) => isUsedBy(agent, source) && isTurnedOn(config, source));

export function ownersOf(config: ConfigStore, source: ServerSource): string[] {
  if (!isTurnedOn(config, source)) return [];
  if (isShared(source)) return [YOU];
  return [...agentsUsing(config, source), ...(source.kind === "plugin" ? [YOU] : [])];
}

export function requireSource(config: ConfigStore, id: string): ServerSource {
  const source = sourcesOf(config).find((each) => each.id === id);
  if (!source) throw new UserError(`There is no server ${id}`);
  return source;
}

export function requireConnector(config: ConfigStore, id: string) {
  const connector = config.global.connectors[id];
  if (!connector) throw new UserError(`There is no connector ${id}`);
  return connector;
}

export function sourceOfTool(config: ConfigStore, tool: string): string | null {
  const source = sourcesOf(config).find(({ id }) => tool.startsWith(`mcp__${id}__`));
  return source ? `${source.kind} ${source.name}` : null;
}
