import { type FormEvent, useState } from "react";
import type { AgentSummary, RoutineInput, RoutineSummary } from "../../shared/types.ts";
import { api } from "../api.ts";
import { changedFields } from "../mergeEdits.ts";
import { ModelInput } from "../ModelInput.tsx";
import { Button } from "../ui/Button.tsx";
import { ConfirmButton } from "../ui/ConfirmButton.tsx";
import { Dialog } from "../ui/Dialog.tsx";
import { Field, Input, Select, TextArea } from "../ui/Field.tsx";
import { ErrorNote } from "../ui/Notes.tsx";
import { useAction } from "../useAction.ts";
import { ScheduleField } from "./ScheduleField.tsx";

type Props = { agents: AgentSummary[]; agentId: string; routine?: RoutineSummary; task?: string; onClose: () => void };

const DEFAULT_SCHEDULE = "0 8 * * 1-5";

function toInput(routine: RoutineSummary | undefined, task: string): RoutineInput {
  if (!routine) return { title: "", task, schedule: DEFAULT_SCHEDULE, model: null, enabled: true };
  const { title, schedule, model, enabled } = routine;
  return { title, task: routine.task, schedule, model, enabled };
}

function AgentSelect({ agents, value, onChange }: { agents: AgentSummary[]; value: string; onChange: (agentId: string) => void }) {
  return (
    <Field label="Agent">
      <Select value={value} onChange={(event) => onChange(event.target.value)}>
        {agents.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </Select>
    </Field>
  );
}

export function RoutineDialog({ agents, agentId, routine, task = "", onClose }: Props) {
  const [owner, setOwner] = useState(agentId);
  const [values, setValues] = useState(() => toInput(routine, task));
  const { busy, error, run } = useAction();
  const agent = agents.find(({ id }) => id === owner);
  const change = (changes: Partial<RoutineInput>) => setValues((current) => ({ ...current, ...changes }));
  const finish = async (work: () => Promise<unknown>) => {
    if (await run(work)) onClose();
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    const input = { ...values, title: values.title.trim(), model: values.model?.trim() || null };
    void finish(() => (routine ? api.changeRoutine(owner, routine.id, changedFields(toInput(routine, task), input)) : api.createRoutine(owner, input)));
  };
  return (
    <Dialog title={routine ? "Edit routine" : "New routine"} onClose={onClose}>
      <form data-color={agent?.color} className="grid gap-4" onSubmit={save}>
        {!routine && <AgentSelect agents={agents} value={owner} onChange={setOwner} />}
        <Field label="Title"><Input required data-autofocus maxLength={100} placeholder="Morning news" value={values.title} onChange={(event) => change({ title: event.target.value })} /></Field>
        <Field label="Task" hint="Each run starts a new thread that sees only this text."><TextArea required rows={4} value={values.task} onChange={(event) => change({ task: event.target.value })} /></Field>
        <ScheduleField value={values.schedule} onChange={(schedule) => change({ schedule })} />
        <Field label="Model" hint="Leave empty to use the agent's model."><ModelInput value={values.model ?? ""} placeholder={agent?.model} onChange={(model) => change({ model: model || null })} /></Field>
        <ErrorNote>{error}</ErrorNote>
        <footer className="flex flex-wrap items-center gap-2">
          {routine && <ConfirmButton label="Delete" question="Delete this routine?" disabled={busy} onConfirm={() => void finish(() => api.removeRoutine(owner, routine.id))} />}
          <Button type="submit" variant="primary" className="ml-auto" disabled={busy || !values.title.trim() || !values.task.trim()}>{routine ? "Save changes" : "Create routine"}</Button>
        </footer>
      </form>
    </Dialog>
  );
}
