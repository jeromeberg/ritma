import type { ThinkingChoice, ThinkingLevel } from "../../shared/agents.ts";
import type { App } from "../app.ts";
import { modelOf } from "../models.ts";
import type { StoredThread } from "../store/threads.ts";
import { conversationSetup, findAgent, requireThread } from "./lookup.ts";
import { quickChatProfile } from "./quickChats.ts";

const NO_CHOICE: ThinkingChoice = { level: "off", levels: [] };

export function thinkingOf(app: App, thread: StoredThread): ThinkingChoice {
  if (!findAgent(app, thread)) return NO_CHOICE;
  const { model, thinking } = conversationSetup(app, thread);
  return app.runtime.thinkingChoice(model, thinking);
}

export function quickChatThinking(app: App): ThinkingChoice {
  const profile = quickChatProfile(app);
  return app.runtime.thinkingChoice(modelOf(app.config, profile), profile.thinking);
}

export async function setThinking(app: App, id: string, level: ThinkingLevel) {
  await app.lock(id, async () => {
    requireThread(app, id);
    app.store.threads.setThinking(id, level);
    const thread = requireThread(app, id);
    if (thread.conversationId !== null)
      await app.runtime.configureConversation(thread.conversationId, conversationSetup(app, thread));
  });
  app.changed();
}
