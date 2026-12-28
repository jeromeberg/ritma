import type { ReactNode } from "react";
import type { AgentSettings } from "../../shared/agents.ts";
import { api } from "../api.ts";
import { AutoSaveStatus } from "../ui/AutoSaveStatus.tsx";
import { LoadingNote } from "../ui/Notes.tsx";
import { useAutoSave } from "../useAutoSave.ts";

export type SettingsFields = { draft: AgentSettings; change: (values: Partial<AgentSettings>) => void };

export function SettingsForm({
  agentId,
  children,
}: {
  agentId: string;
  children: (fields: SettingsFields) => ReactNode;
}) {
  const {
    values: draft,
    change,
    error,
    note,
  } = useAutoSave<AgentSettings>(
    { load: () => api.settings(agentId), save: (changes) => api.changeSettings(agentId, changes) },
    agentId,
  );
  if (!draft) return <LoadingNote error={error} />;
  return (
    <div className="grid gap-5">
      {children({ draft, change })}
      <AutoSaveStatus error={error} note={note} />
    </div>
  );
}
