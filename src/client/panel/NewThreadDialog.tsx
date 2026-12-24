import { type FormEvent, useState } from "react";
import type { AgentSummary } from "../../shared/types.ts";
import { api } from "../api.ts";
import { ModelInput } from "../ModelInput.tsx";
import { Button } from "../ui/Button.tsx";
import { Dialog } from "../ui/Dialog.tsx";
import { Field, TextArea } from "../ui/Field.tsx";
import { ErrorNote } from "../ui/Notes.tsx";
import { useAction } from "../useAction.ts";
import { go, threadLink } from "../useLocation.ts";
import { RIGHT_NOW, toWhen, WhenField } from "./WhenField.tsx";

export function NewThreadDialog({ agent, onClose }: { agent: AgentSummary; onClose: () => void }) {
  const [task, setTask] = useState("");
  const [model, setModel] = useState("");
  const [when, setWhen] = useState(RIGHT_NOW);
  const { busy, error, run } = useAction();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const { id } = await api.createThread({ agentId: agent.id, title: "", task, model: model.trim() || null, when: toWhen(when) });
      onClose();
      go(threadLink(id));
    });
  };
  return (
    <Dialog title={`New thread for ${agent.name}`} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Task" hint="The thread sees only this text, not the chat."><TextArea data-autofocus rows={5} value={task} onChange={(event) => setTask(event.target.value)} /></Field>
        <div className="grid gap-1.5"><span className="font-medium">When</span><WhenField value={when} onChange={setWhen} /></div>
        <Field label="Model" hint="Leave empty to use the agent's model."><ModelInput value={model} placeholder={agent.model} onChange={setModel} /></Field>
        <ErrorNote>{error}</ErrorNote>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={busy || !task.trim()}>{when.kind === "now" ? "Start thread" : "Schedule thread"}</Button>
        </div>
      </form>
    </Dialog>
  );
}
