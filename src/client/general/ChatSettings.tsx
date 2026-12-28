import { ModelPicker } from "../models/ModelPicker.tsx";
import { Field } from "../ui/Field.tsx";
import { OptionsForm } from "./OptionsForm.tsx";

export function ChatSettings({ defaultModel }: { defaultModel: string | null }) {
  return (
    <OptionsForm>
      {({ options, onChange }) => (
        <div className="grid max-w-md gap-5 pb-5">
          <Field label="Default model for agents" hint="Used by every agent that has no model of its own.">
            <ModelPicker
              value={options.default_model}
              fallback={{ label: "Ritma's model" }}
              onChange={(model) => onChange({ ...options, default_model: model })}
            />
          </Field>
          <Field label="Quick chat model" hint="Answers your quick chats.">
            <ModelPicker
              value={options.temporary_chats.model ?? null}
              fallback={{ label: "Default model", model: defaultModel }}
              onChange={(model) => onChange({ ...options, temporary_chats: model ? { model } : {} })}
            />
          </Field>
        </div>
      )}
    </OptionsForm>
  );
}
