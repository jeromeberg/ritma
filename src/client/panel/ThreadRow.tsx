import { useState } from "react";
import type { ThreadSummary } from "../../shared/types.ts";
import { api } from "../api.ts";
import { describeStatus, formatCost, formatTime, isWaitingForYou } from "../format.ts";
import { InlineError } from "../ui/Notes.tsx";
import { Button, IconButton } from "../ui/Button.tsx";
import { useAction } from "../useAction.ts";
import { threadLink } from "../useLocation.ts";
import { toWhen, type WhenChoice, WhenField } from "./WhenField.tsx";

const TONIGHT: WhenChoice = { kind: "tonight", time: "" };

function MoveThread({ threadId, onClose }: { threadId: string; onClose: () => void }) {
  const [when, setWhen] = useState(TONIGHT);
  const { busy, error, run } = useAction();
  const move = async () => {
    if (await run(async () => api.schedule(threadId, toWhen(when)))) onClose();
  };
  return (
    <div className="grid w-full gap-2 px-2 pb-2">
      <WhenField value={when} onChange={setWhen} />
      <Button disabled={busy} onClick={move}>
        Move
      </Button>
      <InlineError className="text-xs">{error}</InlineError>
    </div>
  );
}

function ThreadFacts({ thread }: { thread: ThreadSummary }) {
  const color = isWaitingForYou(thread)
    ? "text-attention font-medium"
    : thread.outcome === "failed"
      ? "text-danger"
      : "";
  const time = thread.finishedAt ?? thread.startedAt ?? thread.createdAt;
  return (
    <span className="flex gap-3 text-xs text-muted tabular-nums">
      <span className={color}>{describeStatus(thread)}</span>
      {thread.status !== "todo" && <span>{formatTime(time)}</span>}
      {thread.cost.tokens > 0 && <span className="ml-auto">{formatCost(thread.cost)}</span>}
    </span>
  );
}

export function ThreadRow({ thread, selected }: { thread: ThreadSummary; selected: boolean }) {
  const { busy, error, run } = useAction();
  const [moving, setMoving] = useState(false);
  const waits = thread.status === "todo";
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
      {waits && (
        <IconButton
          icon="play"
          label="Run now"
          disabled={busy}
          onClick={() => run(() => api.schedule(thread.id, { kind: "now" }))}
        />
      )}
      {waits && (
        <IconButton
          icon="moon"
          label="Move to another time"
          aria-expanded={moving}
          onClick={() => setMoving(!moving)}
        />
      )}
      {thread.status !== "done" && (
        <IconButton
          icon="close"
          label="Cancel thread"
          disabled={busy}
          onClick={() => run(() => api.act(thread.id, "cancel"))}
        />
      )}
      {moving && waits && <MoveThread threadId={thread.id} onClose={() => setMoving(false)} />}
      <InlineError className="w-full px-2.5 pb-2 text-xs">{error}</InlineError>
    </li>
  );
}
