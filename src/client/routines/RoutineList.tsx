import { useState } from "react";
import { describeSchedule } from "../../shared/schedule.ts";
import type { AgentSummary, RoutineSummary } from "../../shared/types.ts";
import { api } from "../api.ts";
import { Avatar } from "../Avatar.tsx";
import { formatTime } from "../format.ts";
import { Button } from "../ui/Button.tsx";
import { ErrorNote } from "../ui/Notes.tsx";
import { Switch } from "../ui/Switch.tsx";
import { useAction } from "../useAction.ts";
import { go, threadLink } from "../useLocation.ts";
import { RoutineDialog } from "./RoutineDialog.tsx";

type Entry = { agent: AgentSummary; routine: RoutineSummary };

function describeNextRun({ enabled, nextRun }: RoutineSummary): string {
  if (!enabled) return "Paused";
  return nextRun === null ? "No next run" : `Next run ${formatTime(nextRun)}`;
}

function RoutineRow({ agent, routine, showsAgent, onEdit }: Entry & { showsAgent: boolean; onEdit: () => void }) {
  const { busy, error, run } = useAction();
  const { id, title, task, schedule, enabled, model } = routine;
  const setEnabled = (value: boolean) => run(() => api.changeRoutine(agent.id, id, { enabled: value }));
  const runNow = () => run(async () => {
    go(threadLink((await api.runRoutine(agent.id, id)).id));
  });
  return (
    <li data-color={agent.color} className="flex gap-3 py-4 first:pt-0">
      {showsAgent && <Avatar {...agent} />}
      <div className="grid min-w-0 flex-1 gap-1">
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 wrap-anywhere">{title}</h3>
          <Switch label={enabled ? `Pause ${title}` : `Resume ${title}`} checked={enabled} disabled={busy} onChange={setEnabled} />
        </div>
        <p className={enabled ? "text-tone" : "text-muted"}>{describeSchedule(schedule)}</p>
        <p className="text-xs text-muted">{showsAgent && `${agent.name}. `}{describeNextRun(routine)}{model && `. Uses ${model}`}</p>
        <p className="line-clamp-3 whitespace-pre-line text-muted wrap-anywhere">{task}</p>
        <div className="-ml-3 flex gap-1">
          <Button variant="quiet" icon="play" disabled={busy} aria-label={`Run ${title} now`} onClick={runNow}>Run now</Button>
          <Button variant="quiet" icon="edit" aria-label={`Edit ${title}`} onClick={onEdit}>Edit</Button>
        </div>
        <ErrorNote>{error}</ErrorNote>
      </div>
    </li>
  );
}

function RoutineGroup({ label, entries, showsAgent, onEdit }: { label: string; entries: Entry[]; showsAgent: boolean; onEdit: (entry: Entry) => void }) {
  if (entries.length === 0) return null;
  return (
    <section>
      <h2 className="mb-3 text-muted">{label} <span className="font-normal">{entries.length}</span></h2>
      <ul className="divide-y divide-line">
        {entries.map((entry) => <RoutineRow key={`${entry.agent.id}/${entry.routine.id}`} {...entry} showsAgent={showsAgent} onEdit={() => onEdit(entry)} />)}
      </ul>
    </section>
  );
}

export function RoutineList({ agents, showsAgent }: { agents: AgentSummary[]; showsAgent: boolean }) {
  const [editing, setEditing] = useState<Entry>();
  const entries = agents.flatMap((agent) => agent.routines.map((routine) => ({ agent, routine })));
  const group = { showsAgent, onEdit: setEditing };
  return (
    <div className="grid gap-6">
      <RoutineGroup label="Active" entries={entries.filter(({ routine }) => routine.enabled)} {...group} />
      <RoutineGroup label="Paused" entries={entries.filter(({ routine }) => !routine.enabled)} {...group} />
      {editing && <RoutineDialog agents={agents} agentId={editing.agent.id} routine={editing.routine} onClose={() => setEditing(undefined)} />}
    </div>
  );
}
