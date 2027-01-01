import type { ThreadSummary } from "../../shared/types.ts";
import { describeStatus, formatCost, formatTime, isWaitingForYou } from "../format.ts";

export function ThreadFacts({ thread }: { thread: ThreadSummary }) {
  const color = isWaitingForYou(thread)
    ? "text-attention font-medium"
    : thread.outcome === "failed"
      ? "text-danger"
      : "";
  const time = thread.finishedAt ?? thread.startedAt ?? thread.createdAt;
  return (
    <span className="flex flex-wrap gap-x-3 text-xs whitespace-nowrap text-muted tabular-nums">
      <span className={color}>{describeStatus(thread)}</span>
      {thread.status !== "todo" && <span>{formatTime(time)}</span>}
      {thread.cost.tokens > 0 && <span className="ml-auto">{formatCost(thread.cost)}</span>}
    </span>
  );
}
