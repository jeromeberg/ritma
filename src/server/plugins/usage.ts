import type { PluginConfig } from "../config/plugin.ts";
import type { AgentConfig } from "../config/schema.ts";
import type { ConfigStore } from "../config/store.ts";
import type { PluginAgent } from "../../shared/plugins.ts";
import { UserError } from "../errors.ts";
import { modelOf } from "../models.ts";

export const isEnabled = (config: ConfigStore, id: string): boolean =>
  config.plugins.has(id) && !config.global.disabled_plugins.includes(id);

export function enabledPluginsOf(config: ConfigStore, { plugins }: Pick<AgentConfig, "plugins">): PluginConfig[] {
  return [...config.plugins.values()].filter(({ id }) => plugins.includes(id) && isEnabled(config, id));
}

export const agentsWith = (config: ConfigStore, pluginId: string): PluginAgent[] =>
  [...config.agents.values()]
    .filter(({ plugins }) => plugins.includes(pluginId))
    .map((agent) => ({ id: agent.id, name: agent.name, model: modelOf(config, agent) }));

export function requirePlugin(config: ConfigStore, id: string): PluginConfig {
  const plugin = config.plugins.get(id);
  if (!plugin) throw new UserError(`The plugin ${id} is not installed`);
  return plugin;
}
