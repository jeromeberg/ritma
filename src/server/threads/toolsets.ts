import { ORCHESTRATOR_ID } from "../../shared/app.ts";
import type { App } from "../app.ts";
import type { AgentConfig } from "../config/schema.ts";
import { modelOf } from "../models.ts";
import type { ToolDefinition } from "../runtime/types.ts";
import { createAgent, newAgentTools } from "../newAgent.ts";
import { browserTools } from "../tools/browser.ts";
import { configurationTools } from "../tools/configuration.ts";
import { desktopTools } from "../tools/desktop.ts";
import { documentationTools } from "../tools/documentation.ts";
import { fileTools } from "../tools/files.ts";
import { routineTool } from "../tools/routine.ts";
import { selfEditTools } from "../tools/selfEdit.ts";
import { skillTools } from "../tools/skills.ts";
import { submitPluginTool } from "../tools/submitPlugin.ts";
import { shellTool } from "../tools/shell.ts";
import { chatThreadTools, delegationTools, finishThreadTool, type ThreadActions } from "../tools/threadTools.ts";
import { webFetchTool } from "../tools/webFetch.ts";
import { tavilyBackend, webSearchTool } from "../tools/webSearch.ts";
import { createWorkspace } from "../tools/workspace.ts";
import { threadActions } from "./actions.ts";
import { fileExchange } from "./fileExchange.ts";
import { hasWorkspace, sandboxOf, threadOfConversation, toolsetOf, workingDirectory } from "./lookup.ts";
import { quickChatProfile } from "./quickChats.ts";
import { countWorkspaceChange } from "./workspaceChange.ts";

function webTools(app: App, { tools }: AgentConfig): ToolDefinition[] {
  const search = app.config.global.web_search;
  return [
    ...(tools.includes("web_search") && search
      ? [webSearchTool(tavilyBackend(() => app.secrets.get(search.api_key_env)))]
      : []),
    ...(tools.includes("web_fetch") ? [webFetchTool()] : []),
  ];
}

function configuredTools(app: App, agent: AgentConfig): ToolDefinition[] {
  const workspace = createWorkspace(
    app.containers,
    sandboxOf(app, agent),
    (id) => workingDirectory(threadOfConversation(app, id)),
    () => countWorkspaceChange(app, agent.id),
  );
  return [
    ...(agent.tools.includes("shell") ? [shellTool(workspace)] : []),
    ...(agent.tools.includes("files") ? fileTools(workspace) : []),
    ...webTools(app, agent),
    ...(agent.tools.includes("browser") ? browserTools(app.browsers.of(agent.id)) : []),
    ...(agent.desktop
      ? desktopTools(app.desktops.of(agent.id), (id) =>
          app.runtime.readsImages(app.store.threads.byConversation(id)?.model ?? modelOf(app.config, agent)),
        )
      : []),
    ...(agent.tools.includes("build_plugins") && hasWorkspace(agent) ? [submitPluginTool(app, agent.id)] : []),
    ...selfEditTools(app.config, agent.id),
    ...skillTools(app.config, agent.id),
    ...documentationTools(),
    routineTool(app, agent.id),
  ];
}

function orchestratorTools(app: App, agentId: string, actions: ThreadActions): ToolDefinition[] {
  return [
    ...delegationTools(actions),
    ...configurationTools({
      config: app.config,
      agentId,
      newAgentTools: () => newAgentTools(app),
      createAgent: (settings, author) => createAgent(app, settings, author),
    }),
  ];
}

function withoutDuplicates(tools: ToolDefinition[]): ToolDefinition[] {
  return [...new Map(tools.toReversed().map((tool) => [tool.name, tool])).values()].reverse();
}

export function installToolsets(app: App, agent: AgentConfig) {
  const common = [...configuredTools(app, agent), ...app.servers.tools(agent.id, fileExchange(app))];
  const actions = threadActions(app);
  const byKind = {
    chat: [
      ...chatThreadTools(actions),
      ...(agent.id === ORCHESTRATOR_ID ? orchestratorTools(app, agent.id, actions) : []),
      ...common,
    ],
    work: [finishThreadTool(actions), ...common],
  };
  for (const kind of ["chat", "work"] as const)
    app.runtime.setToolset(toolsetOf({ agentId: agent.id, kind }), withoutDuplicates(byKind[kind]));
}

export function installQuickChatTools(app: App) {
  const profile = quickChatProfile(app);
  app.runtime.setToolset(toolsetOf({ agentId: profile.id, kind: "quick" }), webTools(app, profile));
}
