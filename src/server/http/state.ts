import { ORCHESTRATOR_ID } from "../../shared/app.ts";
import type { AgentSummary, AppState, Approval, ThreadSummary } from "../../shared/types.ts";
import type { App } from "../app.ts";
import type { AgentConfig } from "../config/schema.ts";
import { defaultModel, modelOf } from "../models.ts";
import { newAgentTools } from "../newAgent.ts";
import { collectProblems } from "../problems.ts";
import type { StoredThread } from "../store/threads.ts";
import { canAlwaysAllow } from "../permissions/alwaysAllow.ts";
import { sourceOfTool } from "../mcp/sources.ts";
import { summarizePlugin } from "../plugins/summary.ts";
import { routineIdFrom } from "../threads/routineOrigin.ts";
import { summarizeRoutines } from "../threads/routines.ts";
import { hasWorkspace, requireThread } from "../threads/lookup.ts";
import { currentQuickChats } from "../threads/quickChats.ts";
import { quickChatThinking, thinkingOf } from "../threads/thinking.ts";
import { currentMonth } from "../threads/usage.ts";

function summarizeAgent(app: App, agent: AgentConfig): AgentSummary {
  const { id, name, description, avatar, color, tools, network, computer, budget } = agent;
  return {
    id,
    name,
    description,
    avatar,
    color,
    model: modelOf(app.config, agent),
    tools,
    network,
    computer,
    monthCost: app.store.usage.ofMonth(id, currentMonth(app)),
    monthLimit: budget.cost_per_month,
    plugins: agent.plugins,
    connectors: agent.connectors,
    servers: app.servers.statuses(id),
    routines: summarizeRoutines(app, agent),
    skills: Object.entries(agent.skills).map(([skill, { description: summary }]) => ({
      id: skill,
      description: summary,
    })),
    memoryCharacters: agent.memory.length,
    browser: app.browsers.state(id),
    desktop: app.desktops.state(id),
    terminal: app.terminals.state(id),
    workspaceChanges: hasWorkspace(agent) ? (app.workspaceChanges.get(id) ?? 0) : null,
  };
}

function summarizeThread(app: App, thread: StoredThread, approvals: Pick<Approval, "threadId">[]): ThreadSummary {
  const { origin, conversationId, costAllowance: _allowance, ...visible } = thread;
  return {
    ...visible,
    thinking: thinkingOf(app, thread),
    routine: routineIdFrom(origin),
    hasConversation: conversationId !== null,
    cost: app.store.usage.ofThread(thread.id),
    pendingApprovals: approvals.filter((approval) => approval.threadId === thread.id).length,
  };
}

export const describeThread = (app: App, id: string): ThreadSummary =>
  summarizeThread(app, requireThread(app, id), app.store.approvals.pending());

export function describeState(app: App): AppState {
  const approvals = app.store.approvals.pending().map(({ callTaskId: _task, status: _status, ...approval }) => ({
    ...approval,
    source: sourceOfTool(app.config, approval.tool),
    canAlwaysAllow: canAlwaysAllow(app, approval),
  }));
  const agents = [...app.config.agents.values()].sort(
    (a, b) => Number(b.id === ORCHESTRATOR_ID) - Number(a.id === ORCHESTRATOR_ID),
  );
  return {
    agents: agents.map((agent) => summarizeAgent(app, agent)),
    threads: app.store.threads.visible().map((thread) => summarizeThread(app, thread, approvals)),
    quickChats: currentQuickChats(app)
      .filter(({ conversationId }) => conversationId !== null)
      .map((chat) => summarizeThread(app, chat, approvals)),
    approvals,
    bookmarks: app.store.bookmarks.all(),
    plugins: [...app.config.plugins.values()].map((plugin) => summarizePlugin(app, plugin)),
    connectors: Object.entries(app.config.global.connectors).map(([id, connector]) => ({ id, ...connector })),
    pluginDrafts: app.drafts.summaries(),
    problems: collectProblems(app),
    memoryLimit: app.config.global.limits.memory_characters,
    defaultModel: defaultModel(app.config) ?? null,
    newAgentTools: newAgentTools(app),
    quickChatThinking: quickChatThinking(app),
    timezone: app.config.global.timezone,
    chatgpt: app.runtime.signIn.state(),
  };
}
