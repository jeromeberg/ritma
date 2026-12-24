import { useState } from "react";
import type { AppState } from "../../shared/types.ts";
import { Button } from "../ui/Button.tsx";
import { EmptyNote } from "../ui/Notes.tsx";
import { Page } from "../ui/Page.tsx";
import { RoutineDialog } from "./RoutineDialog.tsx";
import { RoutineList } from "./RoutineList.tsx";

export function RoutinesView({ state: { agents, plugins } }: { state: AppState }) {
  const [creating, setCreating] = useState(false);
  const firstAgent = agents[0];
  const isEmpty = agents.every(({ routines }) => routines.length === 0);
  const create = firstAgent && (
    <Button variant="primary" icon="plus" onClick={() => setCreating(true)}>
      New routine
    </Button>
  );
  return (
    <Page
      title="Routines"
      lead="A routine starts a thread on a schedule, or when a plugin reports something."
      actions={!isEmpty && create}
    >
      {isEmpty ? (
        <EmptyNote action={create}>
          No routines yet. Create one for work that repeats, such as a news summary every weekday morning.
        </EmptyNote>
      ) : (
        <RoutineList agents={agents} plugins={plugins} showsAgent />
      )}
      {creating && firstAgent && (
        <RoutineDialog agents={agents} plugins={plugins} agentId={firstAgent.id} onClose={() => setCreating(false)} />
      )}
    </Page>
  );
}
