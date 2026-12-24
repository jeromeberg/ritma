import { APP_NAME } from "../../../shared/app.ts";
import { VIEW_PROTOCOL_VERSION, type ViewToolResult } from "../../../shared/plugins.ts";
import { describeFailure, tooManyRequests, unknownMethod } from "./protocolErrors.ts";
import { readMessage, type ScreenMessage } from "./readMessage.ts";
import {
  readContext,
  readFile,
  readLink,
  readTask,
  readToolCall,
  type ScreenFile,
  type ToolCall,
} from "./readParams.ts";
import type { ScreenLook } from "./screenLook.ts";

export type ScreenHost = {
  look: () => ScreenLook;
  callTool: (call: ToolCall) => Promise<ViewToolResult>;
  download: (file: ScreenFile) => void;
  saveFile: (file: ScreenFile) => Promise<{ name: string }>;
  openLink: (address: string) => Promise<void>;
  startThread: (task: string) => Promise<void>;
  describePage: (text: string) => void;
  agents: () => { id: string; name: string }[];
  onReady: () => void;
};
export type ScreenConnection = {
  notify: (method: string, params: Record<string, unknown>, moved?: Transferable[]) => void;
  disconnect: () => void;
};

const MAX_REQUESTS_AT_ONCE = 32;

const describeApp = (look: ScreenLook) => ({
  protocolVersion: VIEW_PROTOCOL_VERSION,
  hostInfo: { name: APP_NAME, version: "1.0.0" },
  hostCapabilities: { openLinks: {}, serverTools: {}, experimental: { ritma: {} } },
  hostContext: {
    ...look,
    locale: navigator.language,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    displayMode: "fullscreen",
  },
});

async function answer(host: ScreenHost, { method, params }: ScreenMessage): Promise<unknown> {
  switch (method) {
    case "ui/initialize":
      return describeApp(host.look());
    case "ping":
      return {};
    case "tools/call":
      return host.callTool(readToolCall(params));
    case "ritma/download":
      host.download(readFile(params));
      return {};
    case "ui/open-link":
      await host.openLink(readLink(params));
      return {};
    case "ui/message":
      await host.startThread(readTask(params));
      return {};
    case "ui/update-model-context":
      host.describePage(readContext(params));
      return {};
    case "ritma/agents":
      return { agents: host.agents() };
    case "ritma/save-file":
      return host.saveFile(readFile(params));
    default:
      throw unknownMethod();
  }
}

export function connectScreen(frame: Window, host: ScreenHost): ScreenConnection {
  let running = 0;
  let isConnected = true;
  const send = (message: Record<string, unknown>, moved: Transferable[] = []) => {
    if (isConnected) frame.postMessage({ jsonrpc: "2.0", ...message }, "*", moved);
  };
  const respond = async (message: ScreenMessage) => {
    const { id } = message;
    try {
      if (running >= MAX_REQUESTS_AT_ONCE) throw tooManyRequests();
      running += 1;
      try {
        send({ id, result: await answer(host, message) });
      } finally {
        running -= 1;
      }
    } catch (error) {
      send({ id, error: describeFailure(error) });
    }
  };
  const receive = ({ source, data }: MessageEvent) => {
    if (source !== frame) return;
    const message = readMessage(data);
    if (!message) return;
    if (message.id !== undefined) void respond(message);
    else if (message.method === "ui/notifications/initialized") host.onReady();
  };
  addEventListener("message", receive);
  return {
    notify: (method, params, moved) => send({ method, params }, moved),
    disconnect: () => {
      isConnected = false;
      removeEventListener("message", receive);
    },
  };
}
