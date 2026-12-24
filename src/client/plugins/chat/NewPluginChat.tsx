import { useState } from "react";
import type { OpenPage, PluginSummary } from "../../../shared/plugins.ts";
import type { AgentSummary } from "../../../shared/types.ts";
import { AgentSelect } from "../../AgentSelect.tsx";
import { api } from "../../api.ts";
import { isSubmitKey } from "../../submitKey.ts";
import { Button } from "../../ui/Button.tsx";
import { Field, TextArea } from "../../ui/Field.tsx";
import { ErrorNote } from "../../ui/Notes.tsx";
import { useAction } from "../../useAction.ts";
import { pluginLink } from "../../useLocation.ts";
import { SharedPage } from "./SharedPage.tsx";

type Props = { plugin: PluginSummary; agents: AgentSummary[]; page: OpenPage | undefined; task: string };

export function NewPluginChat({ plugin, agents, page, task: suggestedTask }: Props) {
  const users = agents.filter(({ plugins }) => plugins.includes(plugin.id));
  const isUsed = users.length > 0;
  const choices = isUsed ? users : agents;
  const [chosen, setChosen] = useState("");
  const [task, setTask] = useState(suggestedTask);
  const { busy, error, run } = useAction();
  const agentId = (choices.find(({ id }) => id === chosen) ?? choices[0])?.id;
  const canStart = !busy && agentId !== undefined && task.trim() !== "";
  const start = () =>
    run(async () => {
      if (!isUsed) await api.enableForAgent(agentId!, "plugin", plugin.id, true);
      const { id } = await api.createThread({
        agentId: agentId!,
        title: "",
        task,
        model: null,
        when: { kind: "now" },
        page,
      });
      location.replace(pluginLink(plugin.id, id));
    });
  return (
    <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto p-4">
      <p className="text-muted">
        An agent works on {plugin.name} while you watch. This starts a thread, which you also find in the agent's side
        panel later.
      </p>
      {!isUsed && (
        <p className="rounded-xl bg-attention-soft p-3 text-attention">
          No agent uses {plugin.name} yet. Starting turns it on for the agent you choose.
        </p>
      )}
      <AgentSelect agents={choices} value={agentId ?? ""} onChange={setChosen} />
      <Field label="Task">
        <TextArea
          autoFocus
          rows={5}
          value={task}
          placeholder="What should the agent do?"
          onChange={(event) => setTask(event.target.value)}
          onKeyDown={(event) => {
            if (!isSubmitKey(event)) return;
            event.preventDefault();
            if (canStart) void start();
          }}
        />
      </Field>
      <SharedPage page={page} />
      <ErrorNote>{error}</ErrorNote>
      <Button variant="primary" icon="send" disabled={!canStart} onClick={start} className="justify-self-end">
        Start
      </Button>
    </div>
  );
}
