import type { PluginSummary } from "../../shared/plugins.ts";
import type { AgentSummary } from "../../shared/types.ts";
import { RoutineList } from "../routines/RoutineList.tsx";
import { Button } from "../ui/Button.tsx";
import { EmptyNote } from "../ui/Notes.tsx";

export function RoutinesTab({
  agent,
  plugins,
  onNewRoutine,
}: {
  agent: AgentSummary;
  plugins: PluginSummary[];
  onNewRoutine: () => void;
}) {
  const newRoutine = (
    <Button icon="plus" onClick={onNewRoutine}>
      New routine
    </Button>
  );
  if (agent.routines.length === 0)
    return (
      <EmptyNote action={newRoutine}>
        A routine starts a thread on a schedule, for example every weekday at 8:00.
      </EmptyNote>
    );
  return (
    <div className="grid gap-5 px-1">
      <div>{newRoutine}</div>
      <RoutineList agents={[agent]} plugins={plugins} showsAgent={false} />
    </div>
  );
}
