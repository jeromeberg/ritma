import type { ThinkingLevel } from "../../shared/agents.ts";
import type { App } from "../app.ts";
import { UserError } from "../errors.ts";
import type { AttachedFile } from "./attach.ts";
import { sendMessage } from "./control.ts";
import { insertChat, titleFrom } from "./create.ts";
import { QUICK_CHAT_ID, quickChatProfile } from "./quickChats.ts";

function requireQuickChatModel(app: App) {
  const { model } = quickChatProfile(app);
  if (!app.runtime.hasModel(model))
    throw new UserError(`The model ${model} for quick chats is not available. Choose another in General settings.`);
}

export async function startQuickChat(
  app: App,
  text: string,
  files: AttachedFile[] = [],
  thinking?: ThinkingLevel,
): Promise<string> {
  requireQuickChatModel(app);
  const title = titleFrom(text || (files[0]?.name ?? ""));
  const { id } = insertChat(app, { agentId: QUICK_CHAT_ID, kind: "quick", title });
  if (thinking) app.store.threads.setThinking(id, thinking);
  try {
    await sendMessage(app, id, text, files);
  } catch (error) {
    app.store.threads.removeUnstarted(id);
    throw error;
  }
  return id;
}
