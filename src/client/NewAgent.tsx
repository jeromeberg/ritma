import { type FormEvent, useState } from "react";
import type { Appearance } from "../shared/agents.ts";
import type { AppState } from "../shared/types.ts";
import { type ToolSettings, ToolSwitches } from "./agent/ToolSwitches.tsx";
import { api } from "./api.ts";
import { AppearancePicker } from "./AppearancePicker.tsx";
import { Avatar } from "./Avatar.tsx";
import { ModelPicker } from "./models/ModelPicker.tsx";
import { Button } from "./ui/Button.tsx";
import { Field, Input, TextArea } from "./ui/Field.tsx";
import { ErrorNote } from "./ui/Notes.tsx";
import { Page } from "./ui/Page.tsx";
import { useAction } from "./useAction.ts";
import { go, threadLink } from "./useLocation.ts";
import { usePrefill } from "./usePrefill.ts";

export function NewAgent({ state }: { state: AppState }) {
  const [values, setValues] = useState({
    name: usePrefill("agent"),
    description: "",
    prompt: "",
  });
  const [model, setModel] = useState<string | null>(null);
  const [appearance, setAppearance] = useState<Appearance>({ avatar: "bob", color: "blue" });
  const [tools, setTools] = useState<ToolSettings>({
    tools: state.newAgentTools,
    network: false,
    computer: false,
    desktop: false,
  });
  const { busy, error, run } = useAction();
  const change = (changes: Partial<typeof values>) => setValues((current) => ({ ...current, ...changes }));
  const create = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const { chatId } = await api.createAgent({ ...values, model: model ?? undefined, ...appearance, ...tools });
      go(threadLink(chatId));
    });
  };
  return (
    <Page
      title="New agent"
      lead="An agent has its own chat, memory, files and routines. You can change everything later in its details."
    >
      <form data-color={appearance.color} className="grid gap-6" onSubmit={create}>
        <div className="flex items-end gap-4">
          <Avatar {...appearance} size="large" />
          <div className="min-w-0 flex-1">
            <Field label="Name">
              <Input
                required
                autoFocus
                maxLength={60}
                placeholder="Researcher"
                value={values.name}
                onChange={(event) => change({ name: event.target.value })}
              />
            </Field>
          </div>
        </div>
        <AppearancePicker value={appearance} onChange={setAppearance} />
        <Field label="Description" hint="What it is for. Ritma reads this when it hands out work.">
          <Input
            maxLength={300}
            value={values.description}
            onChange={(event) => change({ description: event.target.value })}
          />
        </Field>
        <Field label="Model">
          <ModelPicker
            value={model}
            fallback={{ label: "Default model", model: state.defaultModel }}
            onChange={setModel}
          />
        </Field>
        <Field label="Prompt" hint="How it should work and answer.">
          <TextArea
            rows={6}
            placeholder="You are a careful researcher. Name your sources."
            value={values.prompt}
            onChange={(event) => change({ prompt: event.target.value })}
          />
        </Field>
        <fieldset>
          <legend className="font-medium">Tools</legend>
          <ToolSwitches draft={tools} change={(changes) => setTools((current) => ({ ...current, ...changes }))} />
        </fieldset>
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" variant="primary" className="justify-self-start" disabled={busy || !values.name.trim()}>
          Create agent
        </Button>
      </form>
    </Page>
  );
}
