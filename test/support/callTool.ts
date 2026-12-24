import type { App } from "../../src/server/app.ts";
import { toolsetOf } from "../../src/server/threads/lookup.ts";
import { ensureConversation } from "../../src/server/threads/start.ts";
import { chatOf } from "./app.ts";

export async function callTool(
  app: App,
  agentId: string,
  name: string,
  args: Record<string, unknown>,
  signal = new AbortController().signal,
) {
  const chat = chatOf(app, agentId);
  const conversationId = await ensureConversation(app, chat);
  let output = "";
  const context = { conversationId, callTaskId: 1, signal, stream: (text: string) => void (output += text) };
  const result = await app.runtime.toolIn(toolsetOf(chat), name)!.execute(args, context);
  return { ...result, text: result.text ?? output };
}
