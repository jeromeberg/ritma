import type { ReactNode } from "react";
import { QUICK_CHAT_HOURS, QUICK_CHAT_NAME } from "../../shared/quickChats.ts";
import type { AgentSummary, ThreadSummary } from "../../shared/types.ts";
import { Avatar } from "../Avatar.tsx";
import { describeStatus, formatCost, isWaitingForYou } from "../format.ts";
import { buttonClass } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import { detailsLink, threadLink } from "../useLocation.ts";

type Props = {
  agent: AgentSummary | undefined;
  thread: ThreadSummary;
  chatId: string | undefined;
  inspecting: boolean;
  left: ReactNode;
  right: ReactNode;
};

function AgentTitle({ agent }: { agent: AgentSummary }) {
  return (
    <a
      href={detailsLink(agent.id)}
      title={`Open the details of ${agent.name}`}
      className="group/title -m-1 flex min-w-0 items-center gap-3 rounded-xl p-1 pr-2 hover:bg-tone-soft"
    >
      <Avatar {...agent} />
      <h1 className="truncate text-base">{agent.name}</h1>
      <Icon name="chevronRight" className="size-4 text-muted group-hover/title:text-tone" />
    </a>
  );
}

function StatusLabel({ thread }: { thread: ThreadSummary }) {
  const look = isWaitingForYou(thread)
    ? "bg-attention-soft text-attention"
    : thread.outcome === "failed"
      ? "bg-danger-soft text-danger"
      : "bg-sunken text-muted";
  return <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-xs ${look}`}>{describeStatus(thread)}</span>;
}

function WorkTitle({ agent, thread, chatId }: Pick<Props, "agent" | "thread" | "chatId">) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      {agent && (
        <a
          href={detailsLink(agent.id)}
          title={`Open the details of ${agent.name}`}
          aria-label={`Details of ${agent.name}`}
          className="rounded-xl"
        >
          <Avatar {...agent} />
        </a>
      )}
      <div className="min-w-0">
        <h1 className="truncate text-base leading-tight" title={thread.title}>
          {thread.title}
        </h1>
        <p className="mt-0.5 flex items-center gap-2 text-xs">
          {chatId && (
            <a
              href={threadLink(chatId)}
              className="inline-flex items-center gap-0.5 truncate font-medium text-tone hover:underline"
            >
              <Icon name="chevronLeft" className="size-3.5" />
              Chat with {agent?.name}
            </a>
          )}
          <StatusLabel thread={thread} />
        </p>
      </div>
    </div>
  );
}

function QuickChatTitle({ title }: { title: string }) {
  return (
    <>
      <h1 className="truncate text-base leading-tight" title={title}>
        {title}
      </h1>
      <p className="mt-0.5 truncate text-xs text-muted">
        {QUICK_CHAT_NAME}, disappears {QUICK_CHAT_HOURS} hours after the last message
      </p>
    </>
  );
}

export function ThreadHeader({ agent, thread, chatId, inspecting, left, right }: Props) {
  return (
    <header className="flex shrink-0 items-center gap-2 px-4 py-3">
      {left}
      <div className="min-w-0 flex-1">
        {thread.kind === "quick" ? (
          <QuickChatTitle title={thread.title} />
        ) : thread.kind === "work" ? (
          <WorkTitle agent={agent} thread={thread} chatId={chatId} />
        ) : agent ? (
          <div className="flex">
            <AgentTitle agent={agent} />
          </div>
        ) : (
          <h1>{thread.agentId}</h1>
        )}
      </div>
      <p className="shrink-0 text-right text-xs text-muted max-md:hidden">
        <span className="block">{thread.model ?? agent?.model}</span>
        <span className="block tabular-nums">{formatCost(thread.cost)}</span>
      </p>
      <a
        href={threadLink(thread.id, !inspecting)}
        title={inspecting ? "Back to the conversation" : "See the prompt, tools, events and cost"}
        className={buttonClass("quiet")}
      >
        {inspecting ? "Conversation" : "Inspect"}
      </a>
      {right}
    </header>
  );
}
