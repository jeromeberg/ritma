import type { ReactNode } from "react";
import { APP_NAME } from "../../shared/app.ts";
import { QUICK_CHAT_NAME } from "../../shared/quickChats.ts";
import type { IconId } from "../../shared/icons.ts";
import type { AgentSummary, AppState } from "../../shared/types.ts";
import { chatOf } from "../chatOf.ts";
import { Avatar } from "../Avatar.tsx";
import { Drawing } from "../IconTile.tsx";
import { isWaitingForYou } from "../format.ts";
import { countInbox } from "../inbox/items.ts";
import { IconButton } from "../ui/Button.tsx";
import { Icon, type IconName } from "../ui/Icon.tsx";
import { Badge } from "../ui/Notes.tsx";
import {
  BOARD_LINK,
  BOOKMARKS_LINK,
  CONNECTORS_LINK,
  generalLink,
  INBOX_LINK,
  NEW_AGENT_LINK,
  pluginLink,
  PLUGINS_LINK,
  QUICK_CHAT_LINK,
  ROUTINES_LINK,
  threadLink,
} from "../useLocation.ts";

type Props = {
  state: AppState;
  selectedAgent: string | undefined;
  view: string;
  selectedPlugin: string | undefined;
  minimized: boolean;
  onMinimize: (minimized: boolean) => void;
  onQuickChat: () => void;
  onSearch: () => void;
  onHelp: () => void;
  onSignOut: () => void;
};

const ITEM =
  "relative flex w-full items-center gap-3 rounded-xl p-1.5 text-left transition-colors hover:bg-ink/6 aria-current:bg-sheet aria-current:shadow-sm max-md:min-h-11";
const whenMaximized = (minimized: boolean) => (minimized ? "md:hidden" : "");

function summarizeWork(state: AppState, agent: AgentSummary) {
  const threads = state.threads.filter((thread) => thread.agentId === agent.id);
  return {
    chatId: chatOf(threads, agent.id)?.id,
    waiting: threads.filter(isWaitingForYou).length,
    running: threads.filter((thread) => thread.kind === "work" && thread.status === "doing" && !isWaitingForYou(thread))
      .length,
  };
}

function describeWork(agent: AgentSummary, waiting: number, running: number): string {
  if (agent.browser?.control === "user") return "You control the browser";
  if (waiting > 0) return "Needs you";
  if (running > 0) return `Working on ${running} ${running === 1 ? "thread" : "threads"}`;
  return agent.description;
}

function AgentItem({
  state,
  agent,
  selected,
  minimized,
}: {
  state: AppState;
  agent: AgentSummary;
  selected: boolean;
  minimized: boolean;
}) {
  const { chatId, waiting, running } = summarizeWork(state, agent);
  const summary = describeWork(agent, waiting, running);
  return (
    <a
      href={chatId && threadLink(chatId)}
      aria-current={selected || undefined}
      aria-label={summary ? `${agent.name}, ${summary}` : agent.name}
      title={agent.name}
      data-color={agent.color}
      className={ITEM}
    >
      <span className="relative">
        <Avatar {...agent} />
        {waiting > 0 && (
          <span className="absolute -top-1 -right-1 size-3 rounded-full border-2 border-chrome bg-attention" />
        )}
        {waiting === 0 && running > 0 && (
          <span className="absolute -right-1 -bottom-1 size-3 animate-pulse rounded-full border-2 border-chrome bg-success" />
        )}
      </span>
      <span className={`min-w-0 flex-1 ${whenMaximized(minimized)}`}>
        <span className="block truncate font-medium">{agent.name}</span>
        <span className={`block truncate text-xs ${waiting > 0 ? "text-attention" : "text-muted"}`}>{summary}</span>
      </span>
    </a>
  );
}

type Picture = { icon: IconName; picture?: undefined } | { icon?: undefined; picture: IconId };
type ItemLook = Picture & { label: string; minimized: boolean; badge?: ReactNode };

function ItemContent({ icon, picture, label, minimized, badge }: ItemLook) {
  return (
    <>
      <span className="grid h-6 w-9 shrink-0 place-items-center text-muted">
        {icon ? <Icon name={icon} className="size-5" /> : <Drawing icon={picture} className="size-5" />}
      </span>
      <span className={`flex-1 truncate font-medium ${minimized ? "md:sr-only" : ""}`}>{label}</span>
      {badge && <span className={minimized ? "md:absolute md:top-0 md:right-0" : "mr-1.5"}>{badge}</span>}
    </>
  );
}

type PageItemProps = ItemLook & { href: string; selected: boolean; onClick?: () => void };

function PageItem({ href, selected, onClick, ...content }: PageItemProps) {
  return (
    <a
      href={href}
      onClick={onClick}
      aria-current={selected ? "page" : undefined}
      title={content.label}
      className={ITEM}
    >
      <ItemContent {...content} />
    </a>
  );
}

function ActionItem({ onClick, ...content }: { onClick: () => void } & ItemLook) {
  return (
    <button type="button" title={content.label} aria-label={content.label} onClick={onClick} className={ITEM}>
      <ItemContent {...content} />
    </button>
  );
}

export function Sidebar({
  state,
  selectedAgent,
  selectedPlugin,
  view,
  minimized,
  onMinimize,
  onQuickChat,
  onSearch,
  onHelp,
  onSignOut,
}: Props) {
  const inbox = countInbox(state);
  return (
    <nav
      aria-label="Main"
      className={`flex h-full w-72 flex-col overflow-y-auto px-2 py-3 [scrollbar-width:none] ${minimized ? "md:w-16" : "md:w-60"}`}
    >
      <div className="mb-3 flex items-center justify-between pl-2.5">
        <strong className={`text-base tracking-tight ${whenMaximized(minimized)}`}>{APP_NAME}</strong>
        <IconButton
          icon="sidebarLeft"
          label={minimized ? "Show names" : "Show only avatars"}
          aria-expanded={!minimized}
          onClick={() => onMinimize(!minimized)}
          className="max-md:hidden"
        />
      </div>
      <PageItem href={BOARD_LINK} selected={view === "board"} icon="board" label="Board" minimized={minimized} />
      <PageItem
        href={QUICK_CHAT_LINK}
        selected={view === "quick"}
        onClick={onQuickChat}
        icon="quickChat"
        label={QUICK_CHAT_NAME}
        minimized={minimized}
      />
      <ul aria-label="Agents" className="mt-3 grid grid-cols-1 gap-0.5">
        {state.agents.map((agent) => (
          <li key={agent.id}>
            <AgentItem state={state} agent={agent} selected={agent.id === selectedAgent} minimized={minimized} />
          </li>
        ))}
      </ul>
      <PageItem
        href={NEW_AGENT_LINK}
        selected={view === "new-agent"}
        icon="plus"
        label="New agent"
        minimized={minimized}
      />
      <div className="mt-5 grid grid-cols-1 gap-0.5">
        <PageItem
          href={INBOX_LINK}
          selected={view === "inbox"}
          icon="inbox"
          label="Inbox"
          minimized={minimized}
          badge={inbox > 0 && <Badge label={`${inbox} waiting for you`}>{inbox}</Badge>}
        />
        <PageItem
          href={BOOKMARKS_LINK}
          selected={view === "bookmarks"}
          icon="bookmark"
          label="Bookmarks"
          minimized={minimized}
        />
        <PageItem
          href={ROUTINES_LINK}
          selected={view === "routines"}
          icon="routine"
          label="Routines"
          minimized={minimized}
        />
        <PageItem
          href={CONNECTORS_LINK}
          selected={view === "connectors"}
          icon="plug"
          label="Connectors"
          minimized={minimized}
        />
        <PageItem
          href={PLUGINS_LINK}
          selected={view === "plugins" || view === "plugin-details"}
          icon="puzzle"
          label="Plugins"
          minimized={minimized}
        />
        {state.plugins
          .filter(({ enabled, page }) => enabled && page)
          .map(({ id, name, icon }) => (
            <PageItem
              key={id}
              href={pluginLink(id)}
              selected={id === selectedPlugin}
              picture={icon}
              label={name}
              minimized={minimized}
            />
          ))}
      </div>
      <div className="mt-auto grid grid-cols-1 gap-0.5 pt-5">
        <PageItem
          href={generalLink()}
          selected={view === "general"}
          icon="settings"
          label="General settings"
          minimized={minimized}
        />
        <ActionItem onClick={onSearch} icon="search" label="Search" minimized={minimized} />
        <ActionItem onClick={onHelp} icon="help" label="Shortcuts" minimized={minimized} />
        <ActionItem onClick={onSignOut} icon="signOut" label="Sign out" minimized={minimized} />
      </div>
    </nav>
  );
}
