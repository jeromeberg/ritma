import type { AgentAvatar, AgentColor, AgentTool, ThinkingChoice } from "./agents.ts";
import type { DesktopState } from "./desktop.ts";
import type { ControlState } from "./live.ts";
import type { ConnectorSummary } from "./connectors.ts";
import type { PluginDraftSummary, PluginSummary } from "./plugins.ts";
import type { TerminalState } from "./terminal.ts";

export type ThreadKind = "chat" | "work" | "quick";
export type ThreadStatus = "todo" | "doing" | "done";
export type When = { kind: "now" } | { kind: "tonight" } | { kind: "at"; time: number } | { kind: "unscheduled" };
export type Outcome = "succeeded" | "failed" | "cancelled";
export type Report = { done: string; result: string; unresolved: string };
export type NeedsYou = { kind: "question" | "budget" | "uncertain" | "error"; detail: string; at?: number };
export type Cost = { dollars: number; hasUnknown: boolean; tokens: number };

export type Thread = {
  id: string;
  agentId: string;
  kind: ThreadKind;
  title: string;
  task: string;
  createdByThread: string | null;
  model: string | null;
  notBefore: number | null;
  night: boolean;
  parked: boolean;
  status: ThreadStatus;
  outcome: Outcome | null;
  report: Report | null;
  needsYou: NeedsYou | null;
  createdAt: number;
  startedAt: number | null;
  finishedAt: number | null;
};

export type ThreadSummary = Thread & {
  cost: Cost;
  routine: string | null;
  pendingApprovals: number;
  hasConversation: boolean;
  thinking: ThinkingChoice;
};

export type Approval = {
  id: number;
  threadId: string;
  agentId: string;
  callId: string;
  tool: string;
  source: string | null;
  canAlwaysAllow: boolean;
  arguments: Record<string, unknown>;
  detail: string;
  createdAt: number;
};

export type ServerStatus = {
  name: string;
  isShared: boolean;
  status: "connecting" | "connected" | "failed" | "needs_sign_in";
  detail: string;
  toolCount: number;
};

export type RoutineSummary = {
  id: string;
  title: string;
  task: string;
  schedule: string | null;
  on: string | null;
  model: string | null;
  enabled: boolean;
  report_to_chat: boolean;
  nextRun: number | null;
};

export type RoutineInput = {
  title: string;
  task: string;
  schedule: string | null;
  on: string | null;
  model: string | null;
  enabled: boolean;
  report_to_chat: boolean;
};

type SkillSummary = { id: string; description: string };

export type AgentSummary = {
  id: string;
  name: string;
  description: string;
  avatar: AgentAvatar;
  color: AgentColor;
  model: string;
  tools: string[];
  network: boolean;
  computer: boolean;
  monthCost: Cost;
  monthLimit: number;
  plugins: string[];
  connectors: string[];
  servers: ServerStatus[];
  routines: RoutineSummary[];
  skills: SkillSummary[];
  memoryCharacters: number;
  browser: ControlState | null;
  desktop: DesktopState | null;
  terminal: TerminalState | null;
  workspaceChanges: number | null;
};

export type Bookmark = {
  id: number;
  threadId: string;
  messageId: number;
  messageAt: number | null;
  excerpt: string;
  createdAt: number;
};

export type AgentFiles = { "agent.yaml": string; "prompt.md": string; "memory.md": string; "routines.yaml": string };
export type ConfigChange = { commit: string; author: string; at: number; message: string };

export type ConfigProblem = { path: string; message: string; secret?: string; at?: number };

export type Connection = { id: string; connected: boolean; needsKey: boolean; hasKey: boolean; models: string[] };
export type Connections = {
  anthropic: Connection & { usesSubscription: boolean };
  openai: Connection & { usesChatGPT: boolean };
  tavily: Connection;
  endpoints: (Connection & { url: string; settings: EndpointModel[] })[];
};

export type EndpointModel = {
  id: string;
  context_window: number;
  max_tokens: number;
  reasoning: boolean;
  images: boolean;
  price?: { input: number; output: number };
};

export type GeneralOptions = {
  timezone: string;
  default_model: string | null;
  temporary_chats: { model?: string };
  night_window: { start: string; end: string };
  limits: {
    running_threads: number;
    memory_characters: number;
    container: { memory: string; cpus: number; processes: number };
  };
};

export type McpTool = { name: string; title: string; description: string; readOnly: boolean };

export type SecretState = { name: string; isSet: boolean; usedBy: string[] };

export type SignInState = {
  status: "not_used" | "signed_out" | "waiting" | "signed_in";
  url: string | null;
  error: string | null;
};

export type AppState = {
  agents: AgentSummary[];
  threads: ThreadSummary[];
  quickChats: ThreadSummary[];
  approvals: Approval[];
  bookmarks: Bookmark[];
  plugins: PluginSummary[];
  connectors: ConnectorSummary[];
  pluginDrafts: PluginDraftSummary[];
  problems: ConfigProblem[];
  memoryLimit: number;
  defaultModel: string | null;
  newAgentTools: AgentTool[];
  quickChatThinking: ThinkingChoice;
  timezone: string;
  chatgpt: SignInState;
};

export type ToolRequest = { callId: string; name: string; arguments: Record<string, unknown> };

export type Message = { id: number; at: number | null } & (
  | { type: "user"; text: string; source: "user" | "report"; attachments: string[]; images: number }
  | { type: "assistant"; text: string; thinking: string; calls: ToolRequest[]; model: string; error: string | null }
  | { type: "tool"; callId: string; name: string; text: string; isError: boolean }
  | { type: "prompt"; sections: string[]; toolsAdded: string[]; toolsRemoved: string[] }
  | { type: "summary"; text: string }
  | { type: "cleared" }
);

export type BookmarkedMessage = {
  messageId: number;
  thread: Pick<Thread, "agentId" | "kind" | "title"> | null;
  message: Message | null;
};

export type LiveTool = { callId: string; name: string; status: string; output: string };

export type LiveState = {
  busy: boolean;
  text: string;
  thinking: string;
  calls: ToolRequest[];
  tools: LiveTool[];
  queued: string[];
  failure: { reason: string; detail: string } | null;
  retryError: string | null;
};

export type ThreadUpdate = { threadId: string; messages: Message[]; hasEarlier: boolean; live: LiveState };

export type ThreadEvent = { id: number; at: number; type: string; data: Record<string, unknown> };

export type OfferedTool = { name: string; description: string; parameters: unknown };

export type Inspection = {
  systemPrompt: string;
  tools: OfferedTool[];
  events: ThreadEvent[];
  usage: {
    model: string;
    input: number;
    output: number;
    cacheRead: number;
    cacheWrite: number;
    dollars: number | null;
  }[];
};
