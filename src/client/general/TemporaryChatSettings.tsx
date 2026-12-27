import { ModelInput } from "../ModelInput.tsx";
import { Field } from "../ui/Field.tsx";
import { OptionsForm } from "./OptionsForm.tsx";

export function TemporaryChatSettings() {
  return (
    <OptionsForm>
      {({ options, onChange }) => (
        <div className="max-w-md pb-5">
          <Field label="Model" hint="Answers your quick chats. Leave it empty to use Ritma's model.">
            <ModelInput
              value={options.temporary_chats.model ?? ""}
              placeholder="Ritma's model"
              onChange={(model) => onChange({ ...options, temporary_chats: model ? { model } : {} })}
            />
          </Field>
        </div>
      )}
    </OptionsForm>
  );
}
