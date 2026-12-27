import type { App } from "../app.ts";
import type { AgentConfig } from "../config/schema.ts";
import type { StoredThread } from "../store/threads.ts";
import { agentOf } from "./lookup.ts";
import { QUICK_CHAT_ID } from "./quickChats.ts";
import { currentMonth } from "./usage.ts";

const money = (dollars: number) => `$${dollars.toFixed(2)}`;

export function monthlyLimitReached(app: App, agent: AgentConfig): string | undefined {
  const { dollars } = app.store.usage.ofMonth(agent.id, currentMonth(app));
  const limit = agent.budget.cost_per_month;
  if (dollars < limit) return undefined;
  if (agent.id === QUICK_CHAT_ID)
    return `Quick chats spent ${money(dollars)} this month; their limit is ${money(limit)}. They continue next month.`;
  return `${agent.name} spent ${money(dollars)} this month; its limit is ${money(limit)}. Raise cost_per_month in agent.yaml to continue.`;
}

function threadLimitReached(app: App, thread: StoredThread): string | undefined {
  const { dollars } = app.store.usage.ofThread(thread.id);
  if (dollars < thread.costAllowance) return undefined;
  return `This thread spent ${money(dollars)}; its limit is ${money(thread.costAllowance)}.`;
}

export function budgetProblem(app: App, thread: StoredThread): string | undefined {
  return monthlyLimitReached(app, agentOf(app, thread)) ?? threadLimitReached(app, thread);
}

export function extendThreadBudget(app: App, thread: StoredThread) {
  if (!threadLimitReached(app, thread)) return;
  const { dollars } = app.store.usage.ofThread(thread.id);
  const allowance = dollars + agentOf(app, thread).budget.cost_per_thread;
  app.store.threads.setCostAllowance(thread.id, allowance);
  app.store.events.record(thread.id, app.now(), "budget extended", { limit: allowance });
}
