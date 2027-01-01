import type { Cost, Thread, ThreadSummary } from "../shared/types.ts";

export function formatCost({ dollars, hasUnknown, tokens }: Cost): string {
  if (tokens === 0) return "$0";
  const known = dollars > 0 && dollars < 0.01 ? "<$0.01" : `$${dollars.toFixed(2)}`;
  if (!hasUnknown) return known;
  return dollars > 0 ? `${known} + unknown` : "cost unknown";
}

export function formatTokens(tokens: number): string {
  return tokens < 1_000 ? String(tokens) : `${(tokens / 1_000).toFixed(tokens < 100_000 ? 1 : 0)}k`;
}

const SIZE_UNITS = ["bytes", "KB", "MB", "GB", "TB"];

export function formatSize(bytes: number): string {
  const power = Math.min(SIZE_UNITS.length - 1, Math.floor(Math.log2(Math.max(1, bytes)) / 10));
  const value = bytes / 1024 ** power;
  return `${power === 0 || value >= 100 ? Math.round(value) : value.toFixed(1)} ${SIZE_UNITS[power]}`;
}

export function formatTime(at: number): string {
  const sameDay = new Date(at).toDateString() === new Date().toDateString();
  return new Date(at).toLocaleString(
    undefined,
    sameDay ? { timeStyle: "short" } : { dateStyle: "short", timeStyle: "short" },
  );
}

export function isWaitingForYou(thread: ThreadSummary): boolean {
  return thread.needsYou !== null || thread.pendingApprovals > 0;
}

function describeStart({ notBefore, night, parked }: Thread): string {
  if (parked) return "not scheduled";
  if (notBefore === null) return "waiting to start";
  return `${night ? "tonight, " : ""}${formatTime(notBefore)}`;
}

export function describeStatus(thread: Thread & { pendingApprovals: number }): string {
  if (thread.pendingApprovals > 0) return "needs approval";
  if (thread.needsYou)
    return { question: "asks you", budget: "limit reached", uncertain: "uncertain", error: "error" }[
      thread.needsYou.kind
    ];
  if (thread.status === "todo") return describeStart(thread);
  return thread.outcome ?? thread.status;
}
