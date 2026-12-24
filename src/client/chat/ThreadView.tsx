import type { ReactNode } from "react";
import type { AgentSummary, Approval, Bookmark, ThreadSummary } from "../../shared/types.ts";
import type { OpenForm } from "../commands.ts";
import { formatTime } from "../format.ts";
import type { Contact } from "../mentions.ts";
import type { Transcript } from "../useEvents.ts";
import { Composer } from "./Composer.tsx";
import { Conversation } from "./Conversation.tsx";
import { Inspector } from "./Inspector.tsx";
import { NeedsYouNotice } from "./NeedsYouNotice.tsx";
import { ReportCard } from "./ReportCard.tsx";
import { ThreadHeader } from "./ThreadHeader.tsx";

type Props = {
  agent: AgentSummary | undefined;
  thread: ThreadSummary;
  chatId: string | undefined;
  contacts: Contact[];
  transcript: Transcript | undefined;
  approvals: Approval[];
  bookmarks: Bookmark[];
  targetMessage: number | null;
  inspecting: boolean;
  left: ReactNode;
  right: ReactNode;
  onLoadEarlier: () => Promise<void>;
  openForm: OpenForm;
};

function WaitingThread({ thread }: { thread: ThreadSummary }) {
  const start = thread.notBefore === null ? "Starts when a place is free." : `Starts ${thread.night ? "in the night window, from " : ""}${formatTime(thread.notBefore)}.`;
  return (
    <div className="mx-auto w-full max-w-184 min-h-0 flex-1 overflow-y-auto px-4 py-6">
      <p className="mb-3 text-muted">{start}</p>
      <p className="rounded-2xl bg-tone-soft px-4 py-3 leading-relaxed whitespace-pre-wrap wrap-anywhere">{thread.task}</p>
    </div>
  );
}

function EmptyChat({ agent }: { agent: AgentSummary | undefined }) {
  return (
    <div className="grid min-h-0 flex-1 place-content-center gap-1 px-6 text-center">
      <p className="text-base font-medium">Write to {agent?.name ?? "the agent"} to begin</p>
      <p className="max-w-sm text-muted">{agent?.description || "Type / to see what you can create or open from here."}</p>
    </div>
  );
}

function Content(props: Props) {
  const { agent, thread, transcript, approvals, bookmarks, targetMessage, inspecting, onLoadEarlier } = props;
  const isEmpty = !transcript || (transcript.messages.length === 0 && !transcript.live.busy);
  if (inspecting) return <Inspector thread={thread} transcript={transcript} />;
  if (thread.status === "todo") return <WaitingThread thread={thread} />;
  if (isEmpty) return <EmptyChat agent={agent} />;
  return <Conversation transcript={transcript} approvals={approvals} bookmarks={bookmarks} targetMessage={targetMessage} onLoadEarlier={onLoadEarlier} />;
}

export function ThreadView(props: Props) {
  const { thread, transcript, contacts, inspecting, openForm } = props;
  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <ThreadHeader {...props} />
      <Content {...props} />
      {!inspecting && <ReportCard thread={thread} />}
      <NeedsYouNotice key={thread.id} thread={thread} />
      {thread.status !== "todo" && (
        <Composer
          key={`composer-${thread.id}`} threadId={thread.id} agentId={thread.agentId} busy={transcript?.live.busy ?? false} isChat={thread.kind === "chat"} openForm={openForm} contacts={contacts}
          placeholder={thread.status === "done" ? "Write to reopen this thread" : "Write a message, / for commands or @ for another agent"}
        />
      )}
    </main>
  );
}
