import { ORCHESTRATOR_ID } from "../../shared/app.ts";
import { QUICK_CHAT_HOURS, QUICK_CHAT_NAME } from "../../shared/quickChats.ts";
import type { App } from "../app.ts";
import { type AgentConfig, agentSchema } from "../config/schema.ts";
import type { StoredThread } from "../store/threads.ts";

export const QUICK_CHAT_ID = "~quick";

const NO_MODEL = "none/none";
const LIFETIME_MS = QUICK_CHAT_HOURS * 60 * 60 * 1_000;
const SETTINGS = agentSchema.parse({ name: QUICK_CHAT_NAME, model: NO_MODEL, tools: ["web_search", "web_fetch"] });

export function quickChatProfile({ config }: App): AgentConfig {
  const model = config.global.temporary_chats.model ?? config.agents.get(ORCHESTRATOR_ID)?.model ?? NO_MODEL;
  return { ...SETTINGS, model, id: QUICK_CHAT_ID, prompt: "", memory: "", routines: {}, skills: {} };
}

export const currentQuickChats = (app: App): StoredThread[] => app.store.threads.quickChats(app.now() - LIFETIME_MS);

export const hasExpired = (app: App, { id, kind }: StoredThread): boolean =>
  kind === "quick" && !currentQuickChats(app).some((chat) => chat.id === id);

export function watchExpiry(app: App): () => void {
  let known: string[] = [];
  return () => {
    const current = currentQuickChats(app).map(({ id }) => id);
    if (known.some((id) => !current.includes(id))) app.changed();
    known = current;
  };
}
