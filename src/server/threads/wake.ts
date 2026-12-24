import { eventTrigger } from "../../shared/routines.ts";
import type { App } from "../app.ts";
import type { AgentConfig, Routine } from "../config/schema.ts";
import type { PluginEvent } from "../mcp/pluginEvents.ts";
import { createThread } from "./create.ts";

function startInTurn(app: App, agent: AgentConfig, id: string, { title, task, model }: Routine) {
  const queue = `routine:${agent.id}:${id}`;
  if (app.store.threads.hasWaitingIn(queue)) return;
  createThread(app, {
    agentId: agent.id,
    title,
    task,
    model: model ?? null,
    createdByThread: null,
    queue,
    by: `routine ${id}`,
  });
}

const isMeantFor = ({ id, plugins }: AgentConfig, pluginId: string, { agents }: PluginEvent) =>
  plugins.includes(pluginId) && (agents?.includes(id) ?? true);

export function wakeAgents(app: App, pluginId: string, event: PluginEvent) {
  const trigger = eventTrigger(pluginId, event.event);
  for (const agent of app.config.agents.values()) {
    if (!isMeantFor(agent, pluginId, event)) continue;
    for (const [id, routine] of Object.entries(agent.routines)) {
      if (!routine.enabled || routine.on !== trigger) continue;
      try {
        startInTurn(app, agent, id, routine);
      } catch (error) {
        app.reportError(`The routine ${id} of ${agent.name} failed: ${error}`);
      }
    }
  }
}
