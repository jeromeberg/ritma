import { lazy, Suspense, useState } from "react";
import type { AgentSummary } from "../../shared/types.ts";
import { api } from "../api.ts";
import { Button } from "../ui/Button.tsx";
import { ConfirmButton } from "../ui/ConfirmButton.tsx";
import { ErrorNote } from "../ui/Notes.tsx";
import { useAction } from "../useAction.ts";

const TerminalScreen = lazy(() => import("./TerminalScreen.tsx"));

type Props = { agent: AgentSummary; startFolder: string };

export function TerminalTab({ agent, startFolder }: Props) {
  const { busy, error, run } = useAction();
  const [inputError, setInputError] = useState("");
  const isRunning = agent.terminal?.running ?? false;
  const open = () => {
    setInputError("");
    void run(() => api.openTerminal(agent.id, startFolder));
  };
  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {isRunning ? (
          <ConfirmButton
            label="End terminal"
            question="End it? Everything that runs in it stops."
            disabled={busy}
            onConfirm={() => void run(() => api.endTerminal(agent.id))}
          />
        ) : (
          <Button variant="primary" icon="terminal" disabled={busy} onClick={open}>
            {busy ? "Opening" : "Open terminal"}
          </Button>
        )}
      </div>
      <ErrorNote>{error || (isRunning && inputError)}</ErrorNote>
      {isRunning && (
        <Suspense fallback={<p className="text-muted">Loading</p>}>
          <TerminalScreen agentId={agent.id} onError={setInputError} />
        </Suspense>
      )}
      <p className="text-xs text-muted">
        {isRunning
          ? ""
          : `A shell on ${agent.computer ? "the agent's computer" : "the agent's container"}, in /workspace/${startFolder}. Your commands need no approval. `}
        Do not type secrets here: the agent works on the same machine and can see running programs, files and the shell
        history.
      </p>
    </div>
  );
}
