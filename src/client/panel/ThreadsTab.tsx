import { useState } from "react";
import type { ThreadStatus, ThreadSummary } from "../../shared/types.ts";
import { Button } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import { EmptyNote } from "../ui/Notes.tsx";
import { ThreadRow } from "./ThreadRow.tsx";

type SectionProps = {
  label: string;
  threads: ThreadSummary[];
  selectedThread: string | undefined;
  startsOpen: boolean;
};

const SECTIONS: { status: ThreadStatus; label: string }[] = [
  { status: "todo", label: "To do" },
  { status: "doing", label: "Doing" },
  { status: "done", label: "Done" },
];

function ThreadSection({ label, threads, selectedThread, startsOpen }: SectionProps) {
  const [open, setOpen] = useState(startsOpen);
  if (threads.length === 0) return null;
  return (
    <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)} className="group/section">
      <summary className="flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-muted hover:text-ink">
        <Icon name="chevronRight" className="size-3.5 transition-transform group-open/section:rotate-90" />
        <h3 className="text-sm">{label}</h3>
        <span className="text-xs">{threads.length}</span>
      </summary>
      <ul className="mt-1 grid gap-0.5">
        {threads.map((thread) => (
          <ThreadRow key={thread.id} thread={thread} selected={thread.id === selectedThread} />
        ))}
      </ul>
    </details>
  );
}

export function ThreadsTab({
  threads,
  selectedThread,
  onNewThread,
}: {
  threads: ThreadSummary[];
  selectedThread: string | undefined;
  onNewThread: () => void;
}) {
  const newThread = (
    <Button icon="plus" onClick={onNewThread}>
      New thread
    </Button>
  );
  if (threads.length === 0)
    return <EmptyNote action={newThread}>Threads do longer work in the background, so the chat stays free.</EmptyNote>;
  return (
    <div className="grid gap-4">
      <div>{newThread}</div>
      {SECTIONS.map(({ status, label }) => {
        const matching = threads.filter((thread) => thread.status === status);
        const startsOpen = status !== "done" || matching.some(({ id }) => id === selectedThread);
        return (
          <ThreadSection
            key={`${status}-${matching.length > 0}`}
            label={label}
            threads={matching}
            selectedThread={selectedThread}
            startsOpen={startsOpen}
          />
        );
      })}
    </div>
  );
}
