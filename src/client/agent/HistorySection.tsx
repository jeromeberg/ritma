import { useState } from "react";
import type { ConfigChange } from "../../shared/types.ts";
import { api } from "../api.ts";
import { Difference } from "../Difference.tsx";
import { formatTime } from "../format.ts";
import { Icon } from "../ui/Icon.tsx";
import { ConfirmButton } from "../ui/ConfirmButton.tsx";
import { ErrorNote } from "../ui/Notes.tsx";
import { useAction } from "../useAction.ts";
import { useLoaded } from "../useLoaded.ts";
import { Section } from "./Section.tsx";

const authorName = (author: string) => (author === "user" ? "You" : author.replace(/^agent:/, ""));

function ChangeRow({ agentId, change, onUndone }: { agentId: string; change: ConfigChange; onUndone: () => void }) {
  const [difference, setDifference] = useState("");
  const { busy, error, run } = useAction();
  const open = () => {
    if (!difference) void run(async () => setDifference((await api.difference(agentId, change.commit)).difference));
  };
  const undo = async () => {
    if (await run(() => api.undo(agentId, change.commit))) onUndone();
  };
  return (
    <li>
      <details className="group" onToggle={open}>
        <summary className="flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-sunken">
          <Icon name="chevronRight" className="size-4 text-muted transition-transform group-open:rotate-90" />
          <span className="min-w-0 flex-1 wrap-anywhere">
            <span className="font-medium">{authorName(change.author)}</span>{" "}
            <span className="text-muted">{change.message}</span>
          </span>
          <time className="text-xs whitespace-nowrap text-muted" dateTime={new Date(change.at).toISOString()}>
            {formatTime(change.at)}
          </time>
        </summary>
        <div className="grid gap-3 px-2 pt-1 pb-4">
          {difference ? <Difference text={difference} /> : !error && <p className="text-muted">Loading</p>}
          <ErrorNote>{error}</ErrorNote>
          <span>
            <ConfirmButton
              label="Undo this change"
              question="Undo it? Later changes stay."
              disabled={busy}
              onConfirm={undo}
            />
          </span>
        </div>
      </details>
    </li>
  );
}

export function HistorySection({ agentId }: { agentId: string }) {
  const { data: changes, error, refresh } = useLoaded(() => api.history(agentId), agentId);
  return (
    <Section
      title="History"
      lead="Every change to this agent's files, by you or by an agent. Undoing one is a new change."
    >
      <ErrorNote>{error}</ErrorNote>
      {!changes && !error && <p className="text-muted">Loading</p>}
      <ul className="divide-y divide-line">
        {changes?.map((change) => (
          <ChangeRow key={change.commit} agentId={agentId} change={change} onUndone={refresh} />
        ))}
      </ul>
    </Section>
  );
}
