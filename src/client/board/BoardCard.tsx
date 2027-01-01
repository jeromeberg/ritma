import type { AgentSummary, ThreadSummary } from "../../shared/types.ts";
import { Avatar } from "../Avatar.tsx";
import { ThreadActions } from "../threads/ThreadActions.tsx";
import { ThreadFacts } from "../threads/ThreadFacts.tsx";
import { Icon } from "../ui/Icon.tsx";
import { threadLink } from "../useLocation.ts";

function RoutineMark({ agent, routine }: { agent: AgentSummary | undefined; routine: string }) {
  const title = agent?.routines.find(({ id }) => id === routine)?.title ?? routine;
  const label = `Started by the routine ${title}`;
  return (
    <span role="img" aria-label={label} title={label}>
      <Icon name="routine" className="size-3.5" />
    </span>
  );
}

export function BoardCard({ thread, agent }: { thread: ThreadSummary; agent: AgentSummary | undefined }) {
  return (
    <li
      data-color={agent?.color}
      className="flex flex-wrap items-center justify-end rounded-xl border border-line bg-sheet pr-1 pb-1 hover:border-tone"
    >
      <a href={threadLink(thread.id)} className="grid w-full gap-1.5 rounded-xl px-3 pt-2.5 pb-1">
        <span className="line-clamp-2 font-medium wrap-anywhere" title={thread.title}>
          {thread.title}
        </span>
        <ThreadFacts thread={thread} />
      </a>
      <span className="mr-auto flex min-w-0 flex-1 items-center gap-1.5 py-1 pl-3 text-xs text-muted">
        {agent && <Avatar {...agent} size="small" />}
        <span className="truncate">{agent?.name ?? thread.agentId}</span>
        {thread.routine && <RoutineMark agent={agent} routine={thread.routine} />}
      </span>
      <ThreadActions thread={thread} />
    </li>
  );
}
