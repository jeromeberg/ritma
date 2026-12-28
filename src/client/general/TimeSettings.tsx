import { Field, Input } from "../ui/Field.tsx";
import { OptionGroup } from "./OptionGroup.tsx";
import { type OptionsFields, OptionsForm } from "./OptionsForm.tsx";

const TIMEZONES = Intl.supportedValuesOf("timeZone");

function TimeFields({ options, onChange }: OptionsFields) {
  const { timezone, night_window: night } = options;
  const setNight = (changes: Partial<typeof night>) => onChange({ ...options, night_window: { ...night, ...changes } });
  return (
    <OptionGroup
      title="Time"
      hint="Threads you postpone to tonight start inside the night window. Routines use the same timezone."
    >
      <Field label="Timezone">
        <Input
          required
          list="timezones"
          value={timezone}
          onChange={(event) => onChange({ ...options, timezone: event.target.value })}
        />
      </Field>
      <datalist id="timezones">
        {TIMEZONES.map((zone) => (
          <option key={zone} value={zone} />
        ))}
      </datalist>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Night starts">
          <Input
            type="time"
            required
            value={night.start}
            onChange={(event) => setNight({ start: event.target.value })}
          />
        </Field>
        <Field label="Night ends">
          <Input type="time" required value={night.end} onChange={(event) => setNight({ end: event.target.value })} />
        </Field>
      </div>
    </OptionGroup>
  );
}

export const TimeSettings = () => <OptionsForm>{(fields) => <TimeFields {...fields} />}</OptionsForm>;
