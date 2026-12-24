import { useRef, useState } from "react";
import { viewUrl } from "../../api.ts";
import { Button } from "../../ui/Button.tsx";
import { ErrorNote } from "../../ui/Notes.tsx";
import { AnswerQuestion } from "./AnswerQuestion.tsx";
import { useQuestion } from "./useQuestion.ts";
import { type ScreenSource, useScreen } from "./useScreen.ts";

type Props = ScreenSource & { name: string; version: string | null };

const PROBLEMS = {
  slow: "This page does not answer. It may still be starting, or it may be broken.",
  left: "This page tried to open another address, so it was stopped.",
};

function ScreenProblem({ kind, onReload }: { kind: keyof typeof PROBLEMS; onReload: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 px-4 py-3">
      <p className="min-w-0 flex-1 basis-60 text-attention">{PROBLEMS[kind]}</p>
      <Button icon="refresh" onClick={onReload}>
        Load again
      </Button>
    </div>
  );
}

function Screen({ name, onReload, ...source }: Props & { onReload: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const { pending, ask } = useQuestion();
  const { status, error, onLoad } = useScreen(frame, source, ask);
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {error && (
        <div className="p-3">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}
      {(status === "slow" || status === "left") && <ScreenProblem kind={status} onReload={onReload} />}
      {status === "starting" && (
        <p role="status" className="absolute inset-x-0 top-0 px-4 py-3 text-muted">
          Loading
        </p>
      )}
      {status !== "left" && (
        <iframe
          ref={frame}
          title={name}
          src={viewUrl(source.base)}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          onLoad={onLoad}
          className={`min-h-0 w-full flex-1 ${status === "starting" ? "opacity-0" : ""}`}
        />
      )}
      {pending && (
        <AnswerQuestion
          plugin={name}
          agents={source.agents}
          question={pending}
          page={source.page}
          onClosed={() => frame.current?.focus()}
        />
      )}
    </div>
  );
}

export function PluginScreen(props: Props) {
  const [attempt, setAttempt] = useState(0);
  return (
    <Screen key={`${props.base}/${props.version}/${attempt}`} {...props} onReload={() => setAttempt(attempt + 1)} />
  );
}
