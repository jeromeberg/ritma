import { type FormEvent, type ReactNode, useState } from "react";
import type { ControlState, LiveKind } from "../../shared/live.ts";
import { api } from "../api.ts";
import { Button } from "../ui/Button.tsx";
import { Input } from "../ui/Field.tsx";
import { ErrorNote, InlineError } from "../ui/Notes.tsx";
import { useAction } from "../useAction.ts";
import { useLiveInput } from "./useLiveInput.ts";
import { type LiveFrame, useLiveStream } from "./useLiveStream.ts";

type Target = { kind: LiveKind; agentId: string };
type ScreenProps = Target & { frame: LiveFrame | undefined; controlling: boolean; onError: (message: string) => void };

function Screen({ kind, agentId, frame, controlling, onError }: ScreenProps) {
  const input = useLiveInput(kind, agentId, frame, onError);
  if (!frame)
    return (
      <p className="grid aspect-video animate-pulse place-items-center rounded-xl bg-sunken text-muted">
        Starting the {kind}
      </p>
    );
  return (
    <div
      role="application"
      aria-label={`Live ${kind}`}
      tabIndex={0}
      {...(controlling ? input : {})}
      className={`overflow-hidden rounded-xl border-2 ${controlling ? "cursor-default touch-none border-attention" : "border-line"}`}
    >
      <img
        src={`data:image/jpeg;base64,${frame.data}`}
        alt={`Live view of the ${kind}`}
        draggable={false}
        className="w-full select-none"
      />
    </div>
  );
}

function TypeField({ kind, agentId }: Target) {
  const [text, setText] = useState("");
  const { busy, error, run } = useAction();
  const type = async (event: FormEvent) => {
    event.preventDefault();
    if (await run(() => api.liveInput(kind, agentId, [{ type: "text", text }]))) setText("");
  };
  return (
    <form onSubmit={type} className="hidden flex-wrap gap-2 pointer-coarse:flex">
      <Input
        aria-label={`Text for the ${kind}`}
        placeholder="Text for the selected field"
        autoComplete="off"
        autoCapitalize="off"
        value={text}
        onChange={(event) => setText(event.target.value)}
        className="min-w-0 flex-1"
      />
      <Button type="submit" disabled={busy || !text}>
        Type
      </Button>
      <InlineError>{error}</InlineError>
    </form>
  );
}

type Props = Target & {
  state: ControlState | null;
  controlNote: string;
  extraControls?: ReactNode;
  footer?: (url: string) => ReactNode;
};

export function LiveView({ kind, agentId, state, controlNote, extraControls, footer }: Props) {
  const { frame, url, error } = useLiveStream(kind, agentId);
  const [inputError, setInputError] = useState("");
  const control = useAction();
  const controlling = state?.control === "user" && !control.busy;
  const switchControl = () => {
    setInputError("");
    void control.run(() => api.liveControl(kind, agentId, controlling ? "return" : "take"));
  };
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" disabled={control.busy} onClick={switchControl}>
          {controlling ? "Return control" : "Take control"}
        </Button>
      </div>
      {controlling && (
        <aside className="grid gap-3 rounded-xl bg-attention-soft p-3">
          <p className="text-attention">{controlNote}</p>
          {extraControls}
          <TypeField kind={kind} agentId={agentId} />
        </aside>
      )}
      <ErrorNote>{error || control.error || inputError}</ErrorNote>
      <Screen kind={kind} agentId={agentId} frame={frame} controlling={controlling} onError={setInputError} />
      {footer?.(url)}
    </div>
  );
}
