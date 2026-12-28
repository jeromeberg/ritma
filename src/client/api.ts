import type { AgentSettings, Appearance, ThinkingLevel } from "../shared/agents.ts";
import type { Attachment } from "../shared/attachments.ts";
import type { ComputerInfo } from "../shared/computer.ts";
import type { LiveKind } from "../shared/live.ts";
import type { FilePreview, Folder, SavedFile } from "../shared/files.ts";
import type { ConnectorSettings } from "../shared/connectors.ts";
import { LIST_OF, type ServerKind, type ToolLists } from "../shared/mcpServers.ts";
import type { BundledPlugin, OpenPage, PluginDetails, PluginDraft, ViewToolResult } from "../shared/plugins.ts";
import type { SearchResults } from "../shared/search.ts";
import type {
  AgentFiles,
  BookmarkedMessage,
  ConfigChange,
  Connections,
  EndpointModel,
  GeneralOptions,
  Inspection,
  McpTool,
  Message,
  RoutineInput,
  SecretState,
  SignInState,
  ThreadSummary,
  When,
} from "../shared/types.ts";

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  return send<T>(
    method,
    path,
    body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) },
  );
}

async function send<T>(method: string, path: string, options: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, { method, ...options });
  const result = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(result.error ?? `The server answered with status ${response.status}`);
  return result;
}

const asBytes = (content: Blob): RequestInit => ({
  headers: { "content-type": "application/octet-stream" },
  body: content,
});

export type LiveInput = Record<string, unknown> & { type: "mouse" | "key" | "text" };
type ThreadAction = "cancel" | "continue" | "stop";
export type NewThread = {
  agentId: string;
  title: string;
  task: string;
  model: string | null;
  when: When;
  page?: OpenPage;
};

export type NewEndpoint = { id: string; url: string; models: string[]; key?: string };

export type NewAgent = Appearance &
  Pick<AgentSettings, "name" | "description" | "tools" | "network" | "computer" | "desktop"> & {
    model?: string;
    prompt: string;
  };

export const imageUrl = (threadId: string, messageId: number, index: number) =>
  `/api/threads/${threadId}/messages/${messageId}/images/${index}`;

const inQuery = (path: string) => encodeURIComponent(JSON.stringify(path));
const workspacePath = (agentId: string, action: string, path: string) =>
  `/agents/${agentId}/workspace${action}?path=${inQuery(path)}`;
export const fileUrl = (agentId: string, path: string) => `/api${workspacePath(agentId, "/file", path)}`;

export type ComputerAction =
  { kind: "restart" | "reset" | "remove" | "snapshot" } | { kind: "restore" | "removeSnapshot"; snapshot: string };

function computerRequest(action: ComputerAction): ["POST" | "DELETE", string] {
  switch (action.kind) {
    case "remove":
      return ["DELETE", ""];
    case "snapshot":
      return ["POST", "/snapshots"];
    case "restore":
      return ["POST", `/snapshots/${action.snapshot}/restore`];
    case "removeSnapshot":
      return ["DELETE", `/snapshots/${action.snapshot}`];
    default:
      return ["POST", `/${action.kind}`];
  }
}

export type ServerConnection = { kind: ServerKind; id: string; agentId?: string };
const connectionPath = ({ kind, id, agentId }: ServerConnection) =>
  `${agentId ? `/agents/${agentId}` : ""}/${LIST_OF[kind]}/${id}`;
const connectorBase = (connectorId: string) => `/connectors/${connectorId}`;
export const pluginBase = (pluginId: string) => `/plugins/${pluginId}`;
export const draftBase = (draftId: string) => `/plugin-drafts/${draftId}`;
export const bundledBase = (pluginId: string) => `/bundled-plugins/${pluginId}`;
export const pluginFileUrl = (base: string, path: string) =>
  `/api${base}/${path.split("/").map(encodeURIComponent).join("/")}`;
export const viewUrl = (base: string) => `/api${base}/view`;

async function readWorkspaceFile(agentId: string, path: string, maxBytes: number): Promise<ArrayBuffer> {
  const response = await fetch(fileUrl(agentId, path));
  if (!response.ok)
    throw new Error(
      ((await response.json().catch(() => ({}))) as { error?: string }).error ?? "The file could not be read",
    );
  if (Number(response.headers.get("content-length")) > maxBytes) {
    await response.body?.cancel();
    throw new Error("The file is too large to open here");
  }
  return response.arrayBuffer();
}

export const api = {
  session: () => request<{ signedIn: boolean }>("GET", "/session"),
  login: (password: string) => request("POST", "/login", { password }),
  logout: () => request("POST", "/logout"),
  createThread: (thread: NewThread) => request<{ id: string }>("POST", "/threads", thread),
  send: (threadId: string, text: string, files: Attachment[], page?: OpenPage) =>
    request("POST", `/threads/${threadId}/messages`, { text, files, page }),
  startQuickChat: (text: string, files: Attachment[], thinking?: ThinkingLevel) =>
    request<{ id: string }>("POST", "/quick-chats", { text, files, thinking }),
  setThinking: (threadId: string, level: ThinkingLevel) => request("POST", `/threads/${threadId}/thinking`, { level }),
  clear: (threadId: string) => request("POST", `/threads/${threadId}/clear`),
  createAgent: (agent: NewAgent) => request<{ chatId: string }>("POST", "/agents", agent),
  deleteAgent: (agentId: string) => request("DELETE", `/agents/${agentId}`),
  settings: (agentId: string) => request<AgentSettings>("GET", `/agents/${agentId}/settings`),
  changeSettings: (agentId: string, changes: Partial<AgentSettings>) =>
    request<AgentSettings>("PATCH", `/agents/${agentId}/settings`, changes),
  remember: (agentId: string, text: string) => request("POST", `/agents/${agentId}/memory`, { text }),
  skill: (agentId: string, skill: string) => request<{ text: string }>("GET", `/agents/${agentId}/skills/${skill}`),
  saveSkill: (agentId: string, skill: string, base: string, text: string) =>
    request("PUT", `/agents/${agentId}/skills/${skill}`, { base, text }),
  removeSkill: (agentId: string, skill: string) => request("DELETE", `/agents/${agentId}/skills/${skill}`),
  createRoutine: (agentId: string, routine: RoutineInput) =>
    request<{ id: string }>("POST", `/agents/${agentId}/routines`, routine),
  changeRoutine: (agentId: string, routine: string, changes: Partial<RoutineInput>) =>
    request("PATCH", `/agents/${agentId}/routines/${routine}`, changes),
  removeRoutine: (agentId: string, routine: string) => request("DELETE", `/agents/${agentId}/routines/${routine}`),
  runRoutine: (agentId: string, routine: string) =>
    request<{ id: string }>("POST", `/agents/${agentId}/routines/${routine}/run`),
  earlier: (threadId: string, before: number) =>
    request<{ messages: Message[]; hasEarlier: boolean }>("GET", `/threads/${threadId}/messages?before=${before}`),
  thread: (threadId: string) => request<ThreadSummary>("GET", `/threads/${threadId}`),
  search: (text: string, signal: AbortSignal) =>
    send<SearchResults>("GET", `/search?text=${encodeURIComponent(text)}`, { signal }),
  act: (threadId: string, action: ThreadAction) => request("POST", `/threads/${threadId}/${action}`),
  schedule: (threadId: string, when: When) => request("POST", `/threads/${threadId}/schedule`, { when }),
  inspect: (threadId: string) => request<Inspection>("GET", `/threads/${threadId}/inspection`),
  answer: (approvalId: number, allow: boolean) => request("POST", `/approvals/${approvalId}`, { allow }),
  alwaysAllow: (approvalId: number) => request("POST", `/approvals/${approvalId}/always`),
  files: (agentId: string) => request<AgentFiles>("GET", `/agents/${agentId}/files`),
  saveFile: (agentId: string, file: keyof AgentFiles, base: string, text: string) =>
    request("PUT", `/agents/${agentId}/files/${file}`, { base, text }),
  folder: (agentId: string, path: string, limit: number) =>
    request<Folder>("GET", `${workspacePath(agentId, "", path)}&limit=${limit}`),
  previewFile: (agentId: string, path: string) => request<FilePreview>("GET", workspacePath(agentId, "/preview", path)),
  removeFile: (agentId: string, path: string) => request("DELETE", workspacePath(agentId, "/file", path)),
  uploadFile: (agentId: string, folder: string, file: File) =>
    send<{ name: string }>(
      "POST",
      `/agents/${agentId}/workspace/file?folder=${inQuery(folder)}&name=${inQuery(file.name)}`,
      asBytes(file),
    ),
  replaceFile: (agentId: string, path: string, base: string, text: string) =>
    send<SavedFile>("PUT", `${workspacePath(agentId, "/file", path)}&base=${base}`, asBytes(new Blob([text]))),
  computer: (agentId: string) => request<ComputerInfo>("GET", `/agents/${agentId}/computer`),
  changeComputer: (agentId: string, action: ComputerAction) => {
    const [method, path] = computerRequest(action);
    return request<ComputerInfo>(method, `/agents/${agentId}/computer${path}`);
  },
  openTerminal: (agentId: string, folder: string) => request("POST", `/agents/${agentId}/terminal`, { folder }),
  endTerminal: (agentId: string) => request("DELETE", `/agents/${agentId}/terminal`),
  terminalInput: (agentId: string, data: string) => request("POST", `/agents/${agentId}/terminal/input`, { data }),
  terminalSize: (agentId: string, columns: number, rows: number) =>
    request("POST", `/agents/${agentId}/terminal/size`, { columns, rows }),
  configFile: () => request<{ text: string }>("GET", "/config"),
  saveConfigFile: (base: string, text: string) => request("PUT", "/config", { base, text }),
  generalOptions: () => request<GeneralOptions>("GET", "/config/options"),
  changeGeneralOptions: (changes: Partial<GeneralOptions>) =>
    request<GeneralOptions>("PATCH", "/config/options", changes),
  readWorkspaceFile,
  pluginDetails: (pluginId: string) => request<PluginDetails>("GET", pluginBase(pluginId)),
  enablePlugin: (pluginId: string, enabled: boolean) => request("PUT", `${pluginBase(pluginId)}/enabled`, { enabled }),
  removePlugin: (pluginId: string) => request("DELETE", pluginBase(pluginId)),
  deletePluginData: (pluginId: string) => request("DELETE", `${pluginBase(pluginId)}/data`),
  callScreenTool: (base: string, tool: string, values: Record<string, unknown>) =>
    request<ViewToolResult>("POST", `${base}/tools/${encodeURIComponent(tool)}`, { arguments: values }),
  bundledPlugins: () => request<BundledPlugin[]>("GET", "/bundled-plugins"),
  bundledPluginDetails: (pluginId: string) => request<PluginDetails>("GET", bundledBase(pluginId)),
  installBundledPlugin: (pluginId: string) => request("POST", bundledBase(pluginId)),
  saveConnector: (connectorId: string, settings: ConnectorSettings) =>
    request("PUT", connectorBase(connectorId), { settings }),
  enableConnector: (connectorId: string, enabled: boolean) =>
    request("PUT", `${connectorBase(connectorId)}/enabled`, { enabled }),
  removeConnector: (connectorId: string) => request("DELETE", connectorBase(connectorId)),
  signInToConnector: (agentId: string, connectorId: string) =>
    request<{ url: string }>("POST", `/agents/${agentId}${connectorBase(connectorId)}/sign-in`),
  signOutOfConnector: (agentId: string, connectorId: string) =>
    request("POST", `/agents/${agentId}${connectorBase(connectorId)}/sign-out`),
  serverTools: (agentId: string) => request<ToolLists>("GET", `/agents/${agentId}/server-tools`),
  enableForAgent: (agentId: string, kind: ServerKind, id: string, enabled: boolean) =>
    request("PUT", `${connectionPath({ kind, id, agentId })}/enabled`, { enabled }),
  reconnect: (connection: ServerConnection) => request("POST", `${connectionPath(connection)}/reconnect`),
  pluginDraft: (draftId: string) => request<PluginDraft>("GET", draftBase(draftId)),
  startDraft: (draftId: string) => request<{ tools: McpTool[] }>("POST", `${draftBase(draftId)}/start`),
  installDraft: (draftId: string, hash: string) => request("POST", `${draftBase(draftId)}/install`, { hash }),
  discardDraft: (draftId: string) => request("DELETE", draftBase(draftId)),
  secrets: () => request<SecretState[]>("GET", "/secrets"),
  setSecret: (name: string, value: string) => request("PUT", `/secrets/${name}`, { value }),
  dismissErrors: () => request("DELETE", "/problems"),
  setEndpointModels: (id: string, models: EndpointModel[]) =>
    request<Connections>("PUT", `/connections/${id}/models`, { models }),
  connections: () => request<Connections>("GET", "/connections"),
  setKey: (id: string, key: string) => request<Connections>("PUT", `/connections/${id}/key`, { key }),
  addEndpoint: (endpoint: NewEndpoint) => request<Connections>("POST", "/connections/endpoints", endpoint),
  useChatGPT: () => request<Connections>("POST", "/connections/chatgpt"),
  removeConnection: (id: string) => request<Connections>("DELETE", `/connections/${id}`),
  history: (agentId: string) => request<ConfigChange[]>("GET", `/agents/${agentId}/history`),
  difference: (agentId: string, commit: string) =>
    request<{ difference: string }>("GET", `/agents/${agentId}/history/${commit}`),
  undo: (agentId: string, commit: string) => request("POST", `/agents/${agentId}/history/${commit}/undo`),
  bookmarkedMessages: () => request<BookmarkedMessage[]>("GET", "/bookmarks/messages"),
  addBookmark: (threadId: string, messageId: number) => request("POST", "/bookmarks", { threadId, messageId }),
  removeBookmark: (id: number) => request("DELETE", `/bookmarks/${id}`),
  liveControl: (kind: LiveKind, agentId: string, action: "take" | "return") =>
    request("POST", `/${kind}/${agentId}/${action}`),
  liveInput: (kind: LiveKind, agentId: string, inputs: LiveInput[]) =>
    request("POST", `/${kind}/${agentId}/input`, { inputs }),
  browserOpen: (agentId: string, url: string) => request("POST", `/browser/${agentId}/open`, { url }),
  startChatGPT: () => request<SignInState>("POST", "/chatgpt/start"),
  finishChatGPT: (url: string) => request<SignInState>("POST", "/chatgpt/finish", { url }),
  signOutChatGPT: () => request<SignInState>("POST", "/chatgpt/sign-out"),
};
