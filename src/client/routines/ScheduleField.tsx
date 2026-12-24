import { useEffect, useId, useState } from "react";
import { DAYS, describeSchedule, parseSchedule, type Schedule, toCron } from "../../shared/schedule.ts";
import { api } from "../api.ts";
import { Field, Input, Select } from "../ui/Field.tsx";

type Mode = "daily" | "weekdays" | "weekends" | "weekly" | "chosen" | "custom";
type Props = { value: string; onChange: (cron: string) => void };

const PRESETS: Partial<Record<Mode, number[]>> = {
  daily: [0, 1, 2, 3, 4, 5, 6],
  weekdays: [1, 2, 3, 4, 5],
  weekends: [0, 6],
};
const MODES: Record<Mode, string> = {
  daily: "Every day",
  weekdays: "Weekdays",
  weekends: "Weekends",
  weekly: "Once a week",
  chosen: "Chosen days",
  custom: "Custom",
};
const WEEK = [1, 2, 3, 4, 5, 6, 0].map((day) => ({ day, name: DAYS[day]! }));
const FALLBACK: Schedule = { days: [1, 2, 3, 4, 5], time: "08:00" };

function modeOf(schedule: Schedule | null): Mode {
  if (!schedule) return "custom";
  const preset = (Object.keys(PRESETS) as Mode[]).find((mode) => PRESETS[mode]?.join() === schedule.days.join());
  return preset ?? (schedule.days.length === 1 ? "weekly" : "chosen");
}

function daysFor(mode: Mode, current: number[]): number[] {
  return PRESETS[mode] ?? (mode === "weekly" ? [current[0] ?? 1] : current);
}

function useTimezone(): string {
  const [timezone, setTimezone] = useState("");
  useEffect(
    () =>
      void api
        .generalOptions()
        .then((options) => setTimezone(options.timezone))
        .catch(() => undefined),
    [],
  );
  return timezone;
}

function ModeChoice({ mode, onSelect }: { mode: Mode; onSelect: (mode: Mode) => void }) {
  const group = useId();
  return (
    <div role="radiogroup" aria-label="How often" className="flex flex-wrap gap-1.5">
      {(Object.entries(MODES) as [Mode, string][]).map(([name, label]) => (
        <label
          key={name}
          className="cursor-pointer rounded-lg border border-line px-2.5 py-1.5 has-checked:border-tone has-checked:bg-tone-soft has-checked:text-tone has-focus-visible:outline-2 has-focus-visible:outline-tone"
        >
          <input
            type="radio"
            name={group}
            className="sr-only"
            checked={mode === name}
            onChange={() => onSelect(name)}
          />
          {label}
        </label>
      ))}
    </div>
  );
}

function DayToggles({ days, onChange }: { days: number[]; onChange: (days: number[]) => void }) {
  const toggle = (day: number) => onChange(days.includes(day) ? days.filter((each) => each !== day) : [...days, day]);
  return (
    <div role="group" aria-label="Days" className="flex flex-wrap gap-1">
      {WEEK.map(({ day, name }) => (
        <button
          key={day}
          type="button"
          aria-label={name}
          aria-pressed={days.includes(day)}
          disabled={days.length === 1 && days[0] === day}
          onClick={() => toggle(day)}
          className="h-9 min-w-11 rounded-lg border border-line text-muted aria-pressed:border-tone-solid aria-pressed:bg-tone-solid aria-pressed:text-white max-md:h-10"
        >
          {name.slice(0, 3)}
        </button>
      ))}
    </div>
  );
}

function WeekdaySelect({ day, onChange }: { day: number | undefined; onChange: (day: number) => void }) {
  return (
    <Field label="Day">
      <Select value={day} onChange={(event) => onChange(Number(event.target.value))}>
        {WEEK.map((each) => (
          <option key={each.day} value={each.day}>
            {each.name}
          </option>
        ))}
      </Select>
    </Field>
  );
}

function CustomSchedule({ value, onChange }: Props) {
  return (
    <Field
      label="Cron schedule"
      hint="Five fields: minute, hour, day of the month, month, weekday. For example, 0 9 1 * * is the first of every month at 09:00."
    >
      <Input
        required
        className="font-mono"
        spellCheck={false}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

export function ScheduleField({ value, onChange }: Props) {
  const parsed = parseSchedule(value);
  const [mode, setMode] = useState(() => modeOf(parsed));
  const timezone = useTimezone();
  const schedule = parsed ?? FALLBACK;
  const change = (changes: Partial<Schedule>) => onChange(toCron({ ...schedule, ...changes }));
  const select = (next: Mode) => {
    setMode(next);
    if (next !== "custom") change({ days: daysFor(next, schedule.days) });
  };
  return (
    <fieldset className="grid gap-3">
      <legend className="mb-1.5 font-medium">Schedule</legend>
      <ModeChoice mode={mode} onSelect={select} />
      {mode === "custom" ? (
        <CustomSchedule value={value} onChange={onChange} />
      ) : (
        <>
          {mode === "chosen" && <DayToggles days={schedule.days} onChange={(days) => change({ days })} />}
          <div className="flex flex-wrap gap-3">
            {mode === "weekly" && <WeekdaySelect day={schedule.days[0]} onChange={(day) => change({ days: [day] })} />}
            <Field label="Time">
              <Input
                type="time"
                required
                className="w-auto"
                value={schedule.time}
                onChange={(event) => event.target.value && change({ time: event.target.value })}
              />
            </Field>
          </div>
        </>
      )}
      <p aria-live="polite" className="text-muted">
        Runs: {describeSchedule(value) || "not set"}
        {timezone && `, ${timezone.replaceAll("_", " ")} time`}
      </p>
    </fieldset>
  );
}
