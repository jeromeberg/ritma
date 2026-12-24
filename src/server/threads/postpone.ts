import type { When } from "../../shared/types.ts";
import type { App } from "../app.ts";
import { UserError } from "../errors.ts";
import { startWaitingThreads } from "./start.ts";
import { timingOf } from "./timing.ts";

export async function rescheduleThread(app: App, id: string, when: When) {
  await app.lock(id, async () => {
    if (app.store.threads.get(id)?.status !== "todo")
      throw new UserError("Only a thread that has not started can be moved to another time");
    const { notBefore, night } = timingOf(app, when);
    app.store.threads.setTiming(id, notBefore, night);
    app.store.events.record(id, app.now(), when.kind === "now" ? "run now" : "postponed", { notBefore, night });
  });
  app.changed();
  await startWaitingThreads(app);
}
