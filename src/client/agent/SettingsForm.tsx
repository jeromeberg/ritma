import type { FormEvent, ReactNode } from "react";
import type { AgentSettings } from "../../shared/agents.ts";
import { Button } from "../ui/Button.tsx";
import { ErrorNote, LoadingNote } from "../ui/Notes.tsx";
import { api } from "../api.ts";
import { useDraft } from "../useDraft.ts";

export type SettingsFields = { draft: AgentSettings; change: (values: Partial<AgentSettings>) => void };

export function SettingsForm({
  agentId,
  children,
}: {
  agentId: string;
  children: (fields: SettingsFields) => ReactNode;
}) {
  const { draft, change, save, isChanged, busy, error, note } = useDraft<AgentSettings>(
    { load: () => api.settings(agentId), save: (changes) => api.changeSettings(agentId, changes) },
    agentId,
  );
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void save();
  };
  if (!draft) return <LoadingNote error={error} />;
  return (
    <form onSubmit={submit} className="grid gap-5">
      {children({ draft, change })}
      <ErrorNote>{error}</ErrorNote>
      <div className="flex items-center justify-end gap-3">
        <span role="status" className="text-xs text-muted">
          {note}
        </span>
        <Button type="submit" variant="primary" disabled={busy || !isChanged}>
          Save changes
        </Button>
      </div>
    </form>
  );
}
