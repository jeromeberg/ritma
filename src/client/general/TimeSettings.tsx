import { Field } from "../ui/Field.tsx";
import { SavedInput } from "../ui/SavedInput.tsx";
import { OptionGroup } from "./OptionGroup.tsx";
import { type OptionsFields, OptionsForm } from "./OptionsForm.tsx";

const TIMEZONES = Intl.supportedValuesOf("timeZone");

function TimezoneFields({ options, change }: OptionsFields) {
  return (
    <OptionGroup title="Time" hint="Used for routines, the night time and monthly budgets.">
      <Field label="Timezone">
        <SavedInput required list="timezones" value={options.timezone} onSave={(timezone) => change({ timezone })} />
      </Field>
      <datalist id="timezones">
        {TIMEZONES.map((zone) => (
          <option key={zone} value={zone} />
        ))}
      </datalist>
    </OptionGroup>
  );
}

function NightFields({ options, change }: OptionsFields) {
  const { night_window: night } = options;
  const setNight = (changes: Partial<typeof night>) => change({ night_window: { ...night, ...changes } });
  return (
    <OptionGroup title="Night time" hint="Threads you postpone to tonight start between these times.">
      <Field label="Starts">
        <SavedInput type="time" required value={night.start} onSave={(start) => setNight({ start })} />
      </Field>
      <Field label="Ends">
        <SavedInput type="time" required value={night.end} onSave={(end) => setNight({ end })} />
      </Field>
    </OptionGroup>
  );
}

export function TimeSettings() {
  return (
    <OptionsForm>
      {(fields) => (
        <div className="divide-y divide-line">
          <TimezoneFields {...fields} />
          <NightFields {...fields} />
        </div>
      )}
    </OptionsForm>
  );
}
