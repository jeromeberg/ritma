import type { OpenPage } from "../../shared/plugins.ts";
import type { AgentSummary, Approval, Bookmark, ThreadSummary } from "../../shared/types.ts";
import type { OpenForm } from "../commands.ts";
import { api } from "../api.ts";
import { formatTime } from "../format.ts";
import type { Contact } from "../mentions.ts";
import type { Transcript } from "../useEvents.ts";
import { Composer } from "./Composer.tsx";
import { Conversation } from "./Conversation.tsx";
import { NeedsYouNotice } from "./NeedsYouNotice.tsx";
import { ReportCard } from "./ReportCard.tsx";

export type ThreadBodyProps = {
  agent: AgentSummary | undefined;
  thread: ThreadSummary;
  contacts: Contact[];
  transcript: Transcript | undefined;
  approvals: Approval[];
  bookmarks: Bookmark[];
  targetMessage: number | null;
  onLoadEarlier: (until?: number) => Promise<void>;
  openForm: OpenForm;
  page?: OpenPage;
  focusComposer?: boolean;
};

function describeWait({ parked, notBefore, night }: ThreadSummary): string {
  if (parked) return "Not scheduled. It starts when you run it or give it a time.";
  if (notBefore === null) return "Starts when a place is free.";
  return `Starts ${night ? "in the night window, from " : ""}${formatTime(notBefore)}.`;
}

function WaitingThread({ thread }: { thread: ThreadSummary }) {
  return (
    <div className="mx-auto w-full max-w-184 min-h-0 flex-1 overflow-y-auto px-4 py-6">
      <p className="mb-3 text-muted">{describeWait(thread)}</p>
      <p className="rounded-2xl bg-tone-soft px-4 py-3 leading-relaxed whitespace-pre-wrap wrap-anywhere">
        {thread.task}
      </p>
    </div>
  );
}

function EmptyChat({ agent }: { agent: AgentSummary | undefined }) {
  return (
    <div className="grid min-h-0 flex-1 place-content-center gap-1 px-6 text-center">
      <p className="text-base font-medium">Write to {agent?.name ?? "the agent"} to begin</p>
      <p className="max-w-sm text-muted">
        {agent?.description || "Type / to see what you can create or open from here."}
      </p>
    </div>
  );
}

function Content({ agent, thread, transcript, approvals, bookmarks, targetMessage, onLoadEarlier }: ThreadBodyProps) {
  if (thread.status === "todo") return <WaitingThread thread={thread} />;
  if (!transcript && thread.hasConversation) return <div className="min-h-0 flex-1" />;
  if (!transcript || (transcript.messages.length === 0 && !transcript.live.busy)) return <EmptyChat agent={agent} />;
  return (
    <Conversation
      transcript={transcript}
      approvals={approvals}
      bookmarks={bookmarks}
      canBookmark={thread.kind !== "quick"}
      targetMessage={targetMessage}
      onLoadEarlier={onLoadEarlier}
    />
  );
}

export function ThreadBody(props: ThreadBodyProps) {
  const { thread } = props;
  return (
    <>
      <Content {...props} />
      <ReportCard thread={thread} />
      <ThreadFooter {...props} focusComposer={thread.kind === "quick"} />
    </>
  );
}

export function ThreadFooter({ thread, transcript, contacts, openForm, page, focusComposer }: ThreadBodyProps) {
  return (
    <>
      <NeedsYouNotice key={thread.id} thread={thread} />
      {thread.status !== "todo" && (
        <Composer
          key={`composer-${thread.id}`}
          threadId={thread.id}
          agentId={thread.agentId}
          busy={transcript?.live.busy ?? false}
          kind={thread.kind}
          autoFocus={focusComposer}
          openForm={openForm}
          contacts={contacts}
          page={page}
          thinking={{ ...thread.thinking, onChange: (level) => api.setThinking(thread.id, level) }}
          placeholder={thread.kind === "work" && thread.status === "done" ? "Write to reopen this thread" : undefined}
        />
      )}
    </>
  );
}
