import { Field } from "../ui/Field.tsx";
import { SavedInput } from "../ui/SavedInput.tsx";
import { OptionGroup } from "./OptionGroup.tsx";
import { type OptionsFields, OptionsForm } from "./OptionsForm.tsx";

const TIMEZONES = Intl.supportedValuesOf("timeZone");

function TimeFields({ options, change }: OptionsFields) {
  const { timezone, night_window: night } = options;
  const setNight = (changes: Partial<typeof night>) => change({ night_window: { ...night, ...changes } });
  return (
    <OptionGroup
      title="Time"
      hint="Threads you postpone to tonight start inside the night window. Routines use the same timezone."
    >
      <Field label="Timezone">
        <SavedInput required list="timezones" value={timezone} onSave={(value) => change({ timezone: value })} />
      </Field>
      <datalist id="timezones">
        {TIMEZONES.map((zone) => (
          <option key={zone} value={zone} />
        ))}
      </datalist>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Night starts">
          <SavedInput type="time" required value={night.start} onSave={(start) => setNight({ start })} />
        </Field>
        <Field label="Night ends">
          <SavedInput type="time" required value={night.end} onSave={(end) => setNight({ end })} />
        </Field>
      </div>
    </OptionGroup>
  );
}

export const TimeSettings = () => <OptionsForm>{(fields) => <TimeFields {...fields} />}</OptionsForm>;
