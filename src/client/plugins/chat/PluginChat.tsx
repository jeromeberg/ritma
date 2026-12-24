import type { ComponentProps } from "react";
import type { OpenPage, PluginSummary } from "../../../shared/plugins.ts";
import type { AgentSummary, ThreadSummary } from "../../../shared/types.ts";
import { ThreadBody } from "../../chat/ThreadBody.tsx";
import { describeStatus } from "../../format.ts";
import { IconButton } from "../../ui/Button.tsx";
import { threadLink } from "../../useLocation.ts";
import { NewPluginChat } from "./NewPluginChat.tsx";

type Conversation = Pick<
  ComponentProps<typeof ThreadBody>,
  "transcript" | "approvals" | "bookmarks" | "contacts" | "onLoadEarlier" | "openForm"
>;
type Props = Conversation & {
  plugin: PluginSummary;
  agents: AgentSummary[];
  thread: ThreadSummary | undefined;
  page: OpenPage | undefined;
  chat: { task: string; attempt: number };
  onNew: () => void;
  onClose: () => void;
};

function ChatTitle({ thread, agent }: { thread: ThreadSummary; agent: AgentSummary | undefined }) {
  return (
    <a
      href={threadLink(thread.id)}
      title="Open the thread on its own"
      className="min-w-0 flex-1 rounded-lg px-1 hover:bg-tone-soft"
    >
      <h2 className="truncate text-base leading-tight">{thread.title}</h2>
      <p className="truncate text-xs text-muted">
        {agent?.name ?? thread.agentId}, {describeStatus(thread)}
      </p>
    </a>
  );
}

export function PluginChat({ plugin, agents, thread, page, chat, onNew, onClose, ...conversation }: Props) {
  const agent = agents.find(({ id }) => id === thread?.agentId);
  return (
    <aside
      data-color={agent?.color}
      aria-label={`Chat about ${plugin.name}`}
      className="flex h-full w-[min(26rem,calc(100vw-2.5rem))] max-w-full min-w-full flex-col"
    >
      <header className="flex shrink-0 items-center gap-1 px-3 pt-4 pb-3">
        {thread ? <ChatTitle thread={thread} agent={agent} /> : <h2 className="flex-1 px-1 text-base">Ask an agent</h2>}
        {thread && <IconButton icon="plus" label="New chat" onClick={() => onNew()} />}
        <IconButton icon="close" label="Close the chat" onClick={onClose} />
      </header>
      {thread ? (
        <ThreadBody {...conversation} agent={agent} thread={thread} targetMessage={null} page={page} />
      ) : (
        <NewPluginChat key={chat.attempt} task={chat.task} plugin={plugin} agents={agents} page={page} />
      )}
    </aside>
  );
}
