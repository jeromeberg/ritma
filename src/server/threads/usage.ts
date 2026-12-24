import type { App } from "../app.ts";
import type { StoredThread } from "../store/threads.ts";

export function currentMonth(app: App): string {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: app.config.global.timezone,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(app.now());
  const valueOf = (type: string) => parts.find((part) => part.type === type)?.value;
  return `${valueOf("year")}-${valueOf("month")}`;
}

export async function recordUsage(app: App, thread: StoredThread) {
  if (thread.conversationId === null) return;
  const totals = await app.runtime.usage(thread.conversationId);
  const recorded = new Map(app.store.usage.byModel(thread.id).map((usage) => [usage.model, usage]));
  for (const { priceKnown, dollars, ...total } of totals) {
    const before = recorded.get(total.model) ?? { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, estimate: 0 };
    const input = total.input - before.input;
    const output = total.output - before.output;
    const cacheRead = total.cacheRead - before.cacheRead;
    const cacheWrite = total.cacheWrite - before.cacheWrite;
    if (input + output + cacheRead + cacheWrite <= 0) continue;
    const estimate = dollars - before.estimate;
    app.store.usage.insert({
      threadId: thread.id,
      agentId: thread.agentId,
      at: app.now(),
      month: currentMonth(app),
      model: total.model,
      input,
      output,
      cacheRead,
      cacheWrite,
      estimate,
      dollars: priceKnown ? estimate : null,
    });
  }
}
