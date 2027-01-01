import type { ReactNode } from "react";
import type { AgentSummary, ThreadSummary } from "../../shared/types.ts";
import { BoardCard } from "./BoardCard.tsx";

type Props = { label: string; threads: ThreadSummary[]; agents: AgentSummary[]; note?: ReactNode };

export function BoardColumn({ label, threads, agents, note }: Props) {
  return (
    <section
      aria-label={label}
      className="flex min-h-0 min-w-60 flex-1 flex-col rounded-2xl bg-sunken max-md:flex-none"
    >
      <h2 className="flex items-baseline gap-2 px-4 pt-3 pb-2">
        {label}
        <span className="text-xs font-normal text-muted">{threads.length}</span>
      </h2>
      {note && <div className="px-4 pb-2 text-xs">{note}</div>}
      {threads.length === 0 ? (
        <p className="px-4 pb-4 text-muted">No threads</p>
      ) : (
        <ul className="grid min-h-0 content-start gap-2 overflow-y-auto px-2 pb-2">
          {threads.map((thread) => (
            <BoardCard key={thread.id} thread={thread} agent={agents.find(({ id }) => id === thread.agentId)} />
          ))}
        </ul>
      )}
    </section>
  );
}
