import type { NeedsYou } from "../../shared/types.ts";
import type { App } from "../app.ts";
import type { StoredThread } from "../store/threads.ts";

export function askForYou(app: App, thread: StoredThread, needsYou: NeedsYou) {
  app.store.threads.setNeedsYou(thread.id, { ...needsYou, at: app.now() });
  app.store.events.record(thread.id, app.now(), "needs you", needsYou);
  app.changed();
}
