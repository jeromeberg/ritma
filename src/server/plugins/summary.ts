import type { PluginSummary } from "../../shared/plugins.ts";
import type { App } from "../app.ts";
import type { PluginConfig } from "../config/plugin.ts";
import { agentsWith, isEnabled } from "./usage.ts";

export function summarizePlugin(app: App, plugin: PluginConfig): PluginSummary {
  return {
    ...plugin.manifest,
    id: plugin.id,
    enabled: isEnabled(app.config, plugin.id),
    hasSkill: plugin.skill !== undefined,
    viewVersion: plugin.viewHash,
    agents: agentsWith(app.config, plugin.id),
    ...app.servers.summary(plugin.id),
  };
}
