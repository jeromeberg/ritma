import type { ThreadSummary } from "../../shared/types.ts";
import { ThreadActions } from "../threads/ThreadActions.tsx";
import { ThreadFacts } from "../threads/ThreadFacts.tsx";
import { threadLink } from "../useLocation.ts";

export function ThreadRow({ thread, selected }: { thread: ThreadSummary; selected: boolean }) {
  return (
    <li className={`flex flex-wrap items-center rounded-xl ${selected ? "bg-sheet shadow-sm" : "hover:bg-ink/6"}`}>
      <a
        href={threadLink(thread.id)}
        aria-current={selected || undefined}
        className="grid min-w-0 flex-1 gap-0.5 rounded-xl px-2.5 py-2"
      >
        <span className="truncate font-medium" title={thread.title}>
          {thread.title}
        </span>
        <ThreadFacts thread={thread} />
      </a>
      <ThreadActions thread={thread} />
    </li>
  );
}
