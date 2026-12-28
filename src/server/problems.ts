import { MUCH_DISK_GIGABYTES } from "../shared/computer.ts";
import { GLOBAL_FILE, SECRETS_FILE } from "../shared/configFiles.ts";
import { eventTrigger } from "../shared/routines.ts";
import type { ConfigProblem } from "../shared/types.ts";
import type { App } from "./app.ts";
import type { AgentConfig } from "./config/schema.ts";
import { defaultModel } from "./models.ts";
import { MAX_TOOL_NAME } from "./mcp/toolList.ts";
import { ownersOf, type ServerSource, sourcesOf } from "./mcp/sources.ts";
import { enabledPluginsOf } from "./plugins/usage.ts";
import { requiredSecrets } from "./requiredSecrets.ts";
import { hasWorkspace } from "./threads/lookup.ts";

function agentProblems(app: App, agent: AgentConfig): ConfigProblem[] {
  const path = `agents/${agent.id}/agent.yaml`;
  const { web_search: search } = app.config.global;
  const messages = [
    ...(!agent.model || app.runtime.hasModel(agent.model)
      ? []
      : [`The model ${agent.model} is not available. Check providers in config.yaml.`]),
    ...agent.plugins.filter((id) => !app.config.plugins.has(id)).map((id) => `The plugin ${id} is not installed.`),
    ...agent.connectors
      .filter((id) => !app.config.global.connectors[id])
      .map((id) => `The connector ${id} does not exist.`),
    ...Object.keys(agent.permissions)
      .filter((rule) => rule.replace(/\*$/, "").length > MAX_TOOL_NAME)
      .map(
        (rule) =>
          `The permission rule ${rule} is longer than the ${MAX_TOOL_NAME} characters a tool name can have, so it has no effect. End it with * or use the name shown in the interface.`,
      ),
    ...(agent.computer && app.fullComputers.has(agent.id)
      ? [
          `The computer, its files and snapshots use more than ${MUCH_DISK_GIGABYTES} GB of disk. Clean up, delete snapshots or reset it under Tools.`,
        ]
      : []),
    ...(agent.tools.includes("web_search") && !search
      ? ["web_search is enabled, but config.yaml has no web_search section."]
      : []),
  ];
  return messages.map((message) => ({ path, message }));
}

function routineProblems(app: App, agent: AgentConfig): ConfigProblem[] {
  const triggers = enabledPluginsOf(app.config, agent).flatMap(({ id, manifest }) =>
    manifest.events.map((event) => eventTrigger(id, event)),
  );
  const stuck = Object.entries(agent.routines).filter(
    ([, { enabled, on }]) => enabled && on !== undefined && !triggers.includes(on),
  );
  return stuck.map(([id, { on }]) => ({
    path: `agents/${agent.id}/routines.yaml`,
    message: `The routine ${id} waits for ${on}, but no plugin that is on for this agent reports it.`,
  }));
}

function temporaryChatProblems(app: App): ConfigProblem[] {
  const { model } = app.config.global.temporary_chats;
  if (!model || app.runtime.hasModel(model)) return [];
  return [{ path: GLOBAL_FILE, message: `The model ${model} for quick chats is not available.` }];
}

function defaultModelProblems({ config, runtime }: App): ConfigProblem[] {
  const { default_model: chosen } = config.global;
  if (chosen && !runtime.hasModel(chosen))
    return [{ path: GLOBAL_FILE, message: `The default model ${chosen} is not available.` }];
  if (defaultModel(config) || [...config.agents.values()].every(({ model }) => model)) return [];
  const message = "Some agents use the default model, but none is set. Choose one under General settings > Chats.";
  return [{ path: GLOBAL_FILE, message }];
}

function missingSecrets(app: App): ConfigProblem[] {
  const names = requiredSecrets(app)
    .filter(({ name, inUse }) => inUse && app.secrets.get(name) === undefined)
    .map(({ name }) => name);
  return [...new Set(names)].map((name) => ({ path: SECRETS_FILE, message: `${name} is not set.`, secret: name }));
}

const needsAgentImage = (app: App, source: ServerSource): boolean =>
  source.server.type === "local" && ownersOf(app.config, source).length > 0;

const needsGuard = (app: App, source: ServerSource): boolean =>
  needsAgentImage(app, source) && source.server.type === "local" && source.server.hosts.length > 0;

export function collectProblems(app: App): ConfigProblem[] {
  const agents = [...app.config.agents.values()];
  const sources = sourcesOf(app.config);
  const container = app.containerProblem({
    agent:
      agents.some((agent) => hasWorkspace(agent) && !agent.computer) ||
      sources.some((source) => needsAgentImage(app, source)),
    computer: agents.some(({ computer }) => computer) || sources.some((source) => needsGuard(app, source)),
    browser: agents.some(({ tools }) => tools.includes("browser")),
  });
  return [
    ...app.config.problems,
    ...app.bundledPlugins.problems(),
    ...missingSecrets(app),
    ...defaultModelProblems(app),
    ...temporaryChatProblems(app),
    ...agents.flatMap((agent) => [...agentProblems(app, agent), ...routineProblems(app, agent)]),
    ...(container ? [{ path: "docker", message: container }] : []),
    ...app.errors(),
  ];
}
