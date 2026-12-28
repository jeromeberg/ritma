import type { ReactNode } from "react";
import type { AgentSummary, AppState, SignInState, ThreadSummary } from "../../shared/types.ts";
import { Avatar } from "../Avatar.tsx";
import { ChatGPTSignIn } from "../general/ChatGPTSignIn.tsx";
import { formatTime } from "../format.ts";
import { DraftNotice } from "../plugins/DraftNotice.tsx";
import { ConnectorSignIn } from "./ConnectorSignIn.tsx";
import { EmptyNote } from "../ui/Notes.tsx";
import { Icon, type IconName } from "../ui/Icon.tsx";
import { Page } from "../ui/Page.tsx";
import { threadLink } from "../useLocation.ts";
import { ApprovalCard } from "./ApprovalCard.tsx";
import { type InboxItem, inboxItems } from "./items.ts";
import { MissingKey } from "./MissingKey.tsx";
import { ProblemNote } from "./ProblemNote.tsx";
import { ThreadRequest } from "./ThreadRequest.tsx";

const SYSTEM_ICONS: Record<InboxItem["kind"], IconName> = {
  approval: "question",
  question: "question",
  stopped: "alert",
  secret: "key",
  "sign-in": "plug",
  draft: "plug",
  chatgpt: "key",
  problem: "alert",
};

const originOf = (thread: ThreadSummary | undefined, at: number | undefined) =>
  [thread?.kind === "work" ? `In the thread ${thread.title}` : "In the main chat", at && formatTime(at)]
    .filter(Boolean)
    .join(", ");

function ConversationLink({ threadId }: { threadId: string }) {
  return (
    <a className="justify-self-start text-tone hover:underline" href={threadLink(threadId)}>
      Open the conversation
    </a>
  );
}

function ItemContent({ item, chatgpt }: { item: InboxItem; chatgpt: SignInState }): ReactNode {
  switch (item.kind) {
    case "approval":
      return (
        <>
          <ApprovalCard
            approval={item.approval}
            agent={item.agent}
            origin={originOf(item.thread, item.approval.createdAt)}
          />
          <ConversationLink threadId={item.approval.threadId} />
        </>
      );
    case "question":
    case "stopped":
      return (
        <>
          <ThreadRequest thread={item.thread} agent={item.agent} needsYou={item.needsYou} />
          <p className="text-xs text-muted">{originOf(item.thread, item.needsYou.at)}</p>
          <ConversationLink threadId={item.thread.id} />
        </>
      );
    case "secret":
      return <MissingKey name={item.name} message={item.message} />;
    case "sign-in":
      return <ConnectorSignIn agent={item.agent} connector={item.connector} />;
    case "draft":
      return <DraftNotice draft={item.draft} agent={item.agent} />;
    case "chatgpt":
      return (
        <>
          <p className="font-medium">Sign in to ChatGPT to use its models</p>
          <ChatGPTSignIn state={chatgpt} />
        </>
      );
    case "problem":
      return <ProblemNote problem={item.problem} />;
  }
}

function ItemMark({ agent, kind }: { agent: AgentSummary | undefined; kind: InboxItem["kind"] }) {
  if (agent) return <Avatar {...agent} />;
  return (
    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-sunken text-muted">
      <Icon name={SYSTEM_ICONS[kind]} />
    </span>
  );
}

function ItemRow({ item, chatgpt }: { item: InboxItem; chatgpt: SignInState }) {
  const agent = "agent" in item ? item.agent : undefined;
  return (
    <li data-color={agent?.color} className="flex gap-3 py-5 first:pt-0">
      <ItemMark agent={agent} kind={item.kind} />
      <div className="grid min-w-0 flex-1 gap-2">
        <ItemContent item={item} chatgpt={chatgpt} />
      </div>
    </li>
  );
}

export function InboxView({ state }: { state: AppState }) {
  const items = inboxItems(state);
  return (
    <Page title="Inbox" lead={items.length > 0 ? "Everything that waits for you, most urgent first." : undefined}>
      {items.length === 0 ? (
        <EmptyNote>Nothing needs you. Approvals, questions from your agents and problems will appear here.</EmptyNote>
      ) : (
        <ul className="divide-y divide-line">
          {items.map((item) => (
            <ItemRow key={item.key} item={item} chatgpt={state.chatgpt} />
          ))}
        </ul>
      )}
    </Page>
  );
}
