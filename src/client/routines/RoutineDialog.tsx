import { type FormEvent, useState } from "react";
import type { PluginSummary } from "../../shared/plugins.ts";
import type { AgentSummary, RoutineInput, RoutineSummary } from "../../shared/types.ts";
import { AgentSelect } from "../AgentSelect.tsx";
import { api } from "../api.ts";
import { changedFields } from "../mergeEdits.ts";
import { ModelInput } from "../ModelInput.tsx";
import { Button } from "../ui/Button.tsx";
import { ConfirmButton } from "../ui/ConfirmButton.tsx";
import { Dialog } from "../ui/Dialog.tsx";
import { Field, Input, TextArea } from "../ui/Field.tsx";
import { ErrorNote } from "../ui/Notes.tsx";
import { Switch } from "../ui/Switch.tsx";
import { useAction } from "../useAction.ts";
import { DEFAULT_SCHEDULE, TriggerField } from "./TriggerField.tsx";

type Props = {
  agents: AgentSummary[];
  plugins: PluginSummary[];
  agentId: string;
  routine?: RoutineSummary;
  task?: string;
  onClose: () => void;
};

const REPORT_LABEL = "Post the report in the main chat";

function toInput(routine: RoutineSummary | undefined, task: string): RoutineInput {
  if (!routine)
    return {
      title: "",
      task,
      schedule: DEFAULT_SCHEDULE,
      on: null,
      model: null,
      enabled: true,
      report_to_chat: false,
    };
  const { id: _id, nextRun: _nextRun, ...input } = routine;
  return input;
}

export function RoutineDialog({ agents, plugins, agentId, routine, task = "", onClose }: Props) {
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
    void finish(() =>
      routine
        ? api.changeRoutine(owner, routine.id, changedFields(toInput(routine, task), input))
        : api.createRoutine(owner, input),
    );
  };
  return (
    <Dialog title={routine ? "Edit routine" : "New routine"} onClose={onClose}>
      <form data-color={agent?.color} className="grid gap-4" onSubmit={save}>
        {!routine && <AgentSelect agents={agents} value={owner} onChange={setOwner} />}
        <Field label="Title">
          <Input
            required
            data-autofocus
            maxLength={100}
            placeholder="Morning news"
            value={values.title}
            onChange={(event) => change({ title: event.target.value })}
          />
        </Field>
        <Field label="Task" hint="Each run starts a new thread that sees only this text.">
          <TextArea required rows={4} value={values.task} onChange={(event) => change({ task: event.target.value })} />
        </Field>
        <TriggerField schedule={values.schedule} on={values.on} agent={agent} plugins={plugins} onChange={change} />
        <div className="flex items-center justify-between gap-4">
          <span>
            <span className="block font-medium">{REPORT_LABEL}</span>
            <span className="text-xs text-muted">Each run posts its result there. The agent does not answer it.</span>
          </span>
          <Switch
            label={REPORT_LABEL}
            checked={values.report_to_chat}
            onChange={(report_to_chat) => change({ report_to_chat })}
          />
        </div>
        <Field label="Model" hint="Leave empty to use the agent's model.">
          <ModelInput
            value={values.model ?? ""}
            placeholder={agent?.model}
            onChange={(model) => change({ model: model || null })}
          />
        </Field>
        <ErrorNote>{error}</ErrorNote>
        <footer className="flex flex-wrap items-center gap-2">
          {routine && (
            <ConfirmButton
              label="Delete"
              question="Delete this routine?"
              disabled={busy}
              onConfirm={() => void finish(() => api.removeRoutine(owner, routine.id))}
            />
          )}
          <Button
            type="submit"
            variant="primary"
            className="ml-auto"
            disabled={busy || !values.title.trim() || !values.task.trim()}
          >
            {routine ? "Save changes" : "Create routine"}
          </Button>
        </footer>
      </form>
    </Dialog>
  );
}
