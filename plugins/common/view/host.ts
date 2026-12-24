type Json = Record<string, unknown>;
type ToolResult = { content: { type: string; text?: string }[]; structuredContent?: Json; isError?: boolean };
type Answer = { resolve: (result: Json) => void; reject: (error: Error) => void };

export type HostContext = { theme?: "light" | "dark"; locale?: string; timeZone?: string };
export type OpenedFile = { name: string; data: ArrayBuffer };
export type Agent = { id: string; name: string };
export type HostEvents = {
  onContext: (context: HostContext) => void;
  onChanged: () => void;
  onOpenFile: (file: OpenedFile) => void;
};
export type Host = {
  context: HostContext;
  callTool: <Result>(name: string, input: Json) => Promise<Result>;
  download: (name: string, data: ArrayBuffer) => Promise<void>;
  saveFile: (name: string, data: ArrayBuffer) => Promise<string>;
  openLink: (url: string) => Promise<void>;
  suggestThread: (task: string) => Promise<void>;
  agents: () => Promise<Agent[]>;
  describePage: (text: string) => void;
};

const PROTOCOL_VERSION = "2026-01-26";
const ANSWER_TIMEOUT_MS = 60_000;
const USER_ANSWER_TIMEOUT_MS = 24 * 60 * 60_000;
const waiting = new Map<number, Answer>();
let lastId = 0;

const send = (message: Json) => window.parent.postMessage({ jsonrpc: "2.0", ...message }, "*");

function request(method: string, params: Json, timeLimit = ANSWER_TIMEOUT_MS): Promise<Json> {
  lastId += 1;
  const id = lastId;
  return new Promise<Json>((resolve, reject) => {
    const timeout = setTimeout(() => settle(id, { error: { message: "The application did not answer." } }), timeLimit);
    const stopWaiting =
      <Value>(settleWith: (value: Value) => void) =>
      (value: Value) => {
        clearTimeout(timeout);
        settleWith(value);
      };
    waiting.set(id, { resolve: stopWaiting(resolve), reject: stopWaiting(reject) });
    send({ id, method, params });
  });
}

function settle(id: number, message: { result?: Json; error?: { message?: string } }): void {
  const answer = waiting.get(id);
  waiting.delete(id);
  if (message.error) answer?.reject(new Error(message.error.message ?? "The application refused this."));
  else answer?.resolve(message.result ?? {});
}

function notify(events: HostEvents, method: string, params: Json): void {
  if (method === "ui/notifications/host-context-changed") events.onContext(params as HostContext);
  if (method === "ritma/changed") events.onChanged();
  if (method === "ritma/open-file") events.onOpenFile(params as OpenedFile);
}

function receive(events: HostEvents, message: Json): void {
  const { id, method } = message;
  if (typeof method !== "string") return settle(Number(id), message);
  if (id === undefined) return notify(events, method, (message.params ?? {}) as Json);
  if (method === "ping" || method === "ui/resource-teardown") send({ id, result: {} });
  else send({ id, error: { code: -32601, message: "Unknown method" } });
}

async function callTool<Result>(name: string, input: Json): Promise<Result> {
  const result = (await request("tools/call", { name, arguments: input })) as ToolResult;
  if (result.isError) throw new Error(result.content.map(({ text }) => text ?? "").join("\n") || "This did not work.");
  return (result.structuredContent ?? {}) as Result;
}

async function download(name: string, data: ArrayBuffer): Promise<void> {
  await request("ritma/download", { name, data });
}

async function saveFile(name: string, data: ArrayBuffer): Promise<string> {
  const saved = await request("ritma/save-file", { name, data });
  return String(saved.name ?? name);
}

async function openLink(url: string): Promise<void> {
  await request("ui/open-link", { url }, USER_ANSWER_TIMEOUT_MS);
}

async function suggestThread(task: string): Promise<void> {
  await request("ui/message", { role: "user", content: { type: "text", text: task } }, USER_ANSWER_TIMEOUT_MS);
}

async function agents(): Promise<Agent[]> {
  return (await request("ritma/agents", {})).agents as Agent[];
}

function describePage(text: string): void {
  void request("ui/update-model-context", { content: text ? [{ type: "text", text }] : [] }).catch(() => undefined);
}

export async function connectToHost(appName: string, events: HostEvents): Promise<Host> {
  window.addEventListener("message", (event) => {
    if (event.source === window.parent && event.data?.jsonrpc === "2.0") receive(events, event.data as Json);
  });
  const { hostContext } = await request("ui/initialize", {
    protocolVersion: PROTOCOL_VERSION,
    appInfo: { name: appName, version: "1.0.0" },
    appCapabilities: { availableDisplayModes: ["fullscreen"] },
  });
  send({ method: "ui/notifications/initialized" });
  return {
    context: (hostContext ?? {}) as HostContext,
    callTool,
    download,
    saveFile,
    openLink,
    suggestThread,
    agents,
    describePage,
  };
}
