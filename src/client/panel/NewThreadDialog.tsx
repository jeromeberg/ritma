import { type FormEvent, useState } from "react";
import type { OpenPage } from "../../shared/plugins.ts";
import type { AgentSummary } from "../../shared/types.ts";
import { AgentSelect } from "../AgentSelect.tsx";
import { api } from "../api.ts";
import { ModelPicker } from "../models/ModelPicker.tsx";
import { SharedPage } from "../plugins/chat/SharedPage.tsx";
import { Button } from "../ui/Button.tsx";
import { Dialog } from "../ui/Dialog.tsx";
import { Field, TextArea } from "../ui/Field.tsx";
import { ErrorNote } from "../ui/Notes.tsx";
import { useAction } from "../useAction.ts";
import { go, threadLink } from "../useLocation.ts";
import { RIGHT_NOW, toWhen, type WhenChoice, WhenField } from "./WhenField.tsx";

type Props = {
  agents: Pick<AgentSummary, "id" | "name" | "model">[];
  task?: string;
  page?: OpenPage;
  onClose: () => void;
  onStarted?: () => void;
  opensThread?: boolean;
};

const SUBMIT_LABELS: Record<WhenChoice["kind"], string> = {
  now: "Start thread",
  tonight: "Schedule thread",
  at: "Schedule thread",
  unscheduled: "Save thread",
};

export function NewThreadDialog({
  agents,
  task: suggestedTask = "",
  page,
  onClose,
  onStarted = onClose,
  opensThread = true,
}: Props) {
  const [agentId, setAgentId] = useState(agents[0]!.id);
  const [task, setTask] = useState(suggestedTask);
  const [model, setModel] = useState<string | null>(null);
  const [when, setWhen] = useState(RIGHT_NOW);
  const { busy, error, run } = useAction();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const { id } = await api.createThread({
        agentId,
        title: "",
        task,
        model,
        when: toWhen(when),
        page,
      });
      onStarted();
      if (opensThread) go(threadLink(id));
    });
  };
  const isChoosing = agents.length > 1;
  const agent = agents.find(({ id }) => id === agentId);
  return (
    <Dialog title={isChoosing ? "New thread" : `New thread for ${agent?.name}`} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        {isChoosing && <AgentSelect agents={agents} value={agentId} onChange={setAgentId} />}
        <Field label="Task" hint="The thread sees only this text, not the chat.">
          <TextArea data-autofocus rows={5} value={task} onChange={(event) => setTask(event.target.value)} />
        </Field>
        <SharedPage page={page} />
        <div className="grid gap-1.5">
          <span className="font-medium">When</span>
          <WhenField value={when} onChange={setWhen} />
        </div>
        <Field label="Model">
          <ModelPicker value={model} fallback={{ label: "Agent's model", model: agent?.model }} onChange={setModel} />
        </Field>
        <ErrorNote>{error}</ErrorNote>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={busy || !task.trim()}>
            {SUBMIT_LABELS[when.kind]}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
