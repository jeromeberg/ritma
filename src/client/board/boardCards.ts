import type { AppState, ThreadStatus, ThreadSummary } from "../../shared/types.ts";
import { isWaitingForYou } from "../format.ts";
import { inboxItems } from "../inbox/items.ts";

export type BoardColumnId = "needsYou" | ThreadStatus;
export type BoardFilter = { hiddenAgents: string[]; showsRoutines: boolean };
export type BoardCards = Record<BoardColumnId, ThreadSummary[]>;

const columnOf = (thread: ThreadSummary): BoardColumnId => (isWaitingForYou(thread) ? "needsYou" : thread.status);

function isShown(thread: ThreadSummary, { hiddenAgents, showsRoutines }: BoardFilter): boolean {
  if (thread.kind !== "work" || hiddenAgents.includes(thread.agentId)) return false;
  return showsRoutines || thread.routine === null || isWaitingForYou(thread);
}

const startOrder = ({ parked, notBefore }: ThreadSummary) => (parked ? Infinity : (notBefore ?? 0));

function byStart(one: ThreadSummary, other: ThreadSummary): number {
  const [first, second] = [startOrder(one), startOrder(other)];
  return first === second ? one.createdAt - other.createdAt : first - second;
}

export function boardCards(threads: ThreadSummary[], filter: BoardFilter): BoardCards {
  const cards: BoardCards = { needsYou: [], todo: [], doing: [], done: [] };
  for (const thread of threads) if (isShown(thread, filter)) cards[columnOf(thread)].push(thread);
  cards.todo.sort(byStart);
  return cards;
}

export function countInboxBeyond(state: AppState, shown: ThreadSummary[]): number {
  const shownIds = new Set(shown.map(({ id }) => id));
  return inboxItems(state).filter((item) => !("thread" in item && item.thread && shownIds.has(item.thread.id))).length;
}
