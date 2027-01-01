import { useState } from "react";
import type { ThreadSummary } from "../../shared/types.ts";
import { api } from "../api.ts";
import { toWhen, type WhenChoice, WhenField } from "../panel/WhenField.tsx";
import { Button, IconButton } from "../ui/Button.tsx";
import { InlineError } from "../ui/Notes.tsx";
import { useAction } from "../useAction.ts";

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

export function ThreadActions({ thread }: { thread: ThreadSummary }) {
  const { busy, error, run } = useAction();
  const [moving, setMoving] = useState(false);
  const canMove = thread.status === "todo" && !thread.needsYou;
  return (
    <>
      {canMove && (
        <IconButton
          icon="play"
          label="Run now"
          disabled={busy}
          onClick={() => run(() => api.schedule(thread.id, { kind: "now" }))}
        />
      )}
      {canMove && (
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
      {moving && canMove && <MoveThread threadId={thread.id} onClose={() => setMoving(false)} />}
      <InlineError className="w-full px-2.5 pb-2 text-xs">{error}</InlineError>
    </>
  );
}
