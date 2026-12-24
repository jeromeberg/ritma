import type { Skill } from "../config/schema.ts";
import type { ConfigStore } from "../config/store.ts";
import { enabledPluginsOf } from "./usage.ts";

export function skillsOf(config: ConfigStore, agentId: string): Record<string, Skill> {
  const agent = config.agents.get(agentId);
  if (!agent) return {};
  const fromPlugins = enabledPluginsOf(config, agent).flatMap(({ id, skill }) => (skill ? [[id, skill] as const] : []));
  return { ...Object.fromEntries(fromPlugins), ...agent.skills };
}
