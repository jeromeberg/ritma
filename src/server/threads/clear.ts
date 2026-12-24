import type { App } from "../app.ts";
import { UserError } from "../errors.ts";
import { requireThread } from "./lookup.ts";

export async function clearChat(app: App, id: string) {
  await app.lock(id, async () => {
    const { kind, conversationId } = requireThread(app, id);
    if (kind !== "chat") throw new UserError("Only a main chat can be cleared");
    if (conversationId === null) return;
    if ((await app.runtime.status(conversationId)).busy)
      throw new UserError("The agent is working. Stop it first, then clear the chat.");
    await app.runtime.clear(conversationId);
    app.store.threads.setNeedsYou(id, null);
    app.store.events.record(id, app.now(), "cleared by you");
  });
  app.changed();
}
