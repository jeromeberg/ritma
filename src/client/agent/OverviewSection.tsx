import { THINKING_LEVELS, type ThinkingLevel } from "../../shared/agents.ts";
import { api } from "../api.ts";
import { AppearancePicker } from "../AppearancePicker.tsx";
import { FileEditor } from "../FileEditor.tsx";
import { ModelPicker } from "../models/ModelPicker.tsx";
import { Field, Input, Select } from "../ui/Field.tsx";
import { Section } from "./Section.tsx";
import { type SettingsFields, SettingsForm } from "./SettingsForm.tsx";

const THINKING_LABELS: Record<ThinkingLevel, string> = {
  off: "Off",
  minimal: "Minimal",
  low: "Low",
  medium: "Medium",
  high: "High",
};

function IdentityFields({ draft, change, defaultModel }: SettingsFields & { defaultModel: string | null }) {
  return (
    <>
      <Field label="Name">
        <Input required maxLength={60} value={draft.name} onChange={(event) => change({ name: event.target.value })} />
      </Field>
      <Field label="Description" hint="Ritma reads this to decide which work fits this agent.">
        <Input
          maxLength={300}
          value={draft.description}
          onChange={(event) => change({ description: event.target.value })}
        />
      </Field>
      <div className="grid grid-cols-[2fr_1fr] gap-4 max-md:grid-cols-1">
        <Field label="Model">
          <ModelPicker
            value={draft.model}
            fallback={{ label: "Default model", model: defaultModel }}
            onChange={(model) => change({ model })}
          />
        </Field>
        <Field label="Thinking" hint="More thinking is slower and costs more.">
          <Select
            value={draft.thinking}
            onChange={(event) => change({ thinking: event.target.value as ThinkingLevel })}
          >
            {THINKING_LEVELS.map((level) => (
              <option key={level} value={level}>
                {THINKING_LABELS[level]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <AppearancePicker value={{ avatar: draft.avatar, color: draft.color }} onChange={change} />
    </>
  );
}

export function OverviewSection({ agentId, defaultModel }: { agentId: string; defaultModel: string | null }) {
  return (
    <>
      <Section title="Prompt" lead="Who the agent is and how it should work. It is sent with every message.">
        <FileEditor
          label="Prompt"
          isProse
          placeholder="You are..."
          load={async () => (await api.files(agentId))["prompt.md"]}
          save={(base, text) => api.saveFile(agentId, "prompt.md", base, text)}
        />
      </Section>
      <Section title="Profile">
        <SettingsForm agentId={agentId}>
          {(fields) => <IdentityFields {...fields} defaultModel={defaultModel} />}
        </SettingsForm>
      </Section>
    </>
  );
}
