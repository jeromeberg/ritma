import { type Repeat, WEEKDAYS, type Weekday } from "../shared/protocol.ts";

type Value = Repeat | "custom" | null;
type Props = { repeat: Value; start: string; onChange: (repeat: Value) => void };
type Ending = "never" | "until" | "count";

const UNITS: Record<Repeat["every"], [string, string]> = {
  day: ["Every day", "days"],
  week: ["Every week", "weeks"],
  month: ["Every month", "months"],
  year: ["Every year", "years"],
};
const DAY_NAMES: Record<Weekday, string> = {
  MO: "Mon",
  TU: "Tue",
  WE: "Wed",
  TH: "Thu",
  FR: "Fri",
  SA: "Sat",
  SU: "Sun",
};
const TIMES_AT_FIRST = 10;

const weekdayOf = (start: string): Weekday => WEEKDAYS[(new Date(start || Date.now()).getDay() + 6) % 7]!;

export function RepeatFields({ repeat, start, onChange }: Props) {
  const choose = (every: string) => {
    if (every === "custom" || every === "") return onChange(every === "" ? null : "custom");
    onChange({
      every: every as Repeat["every"],
      interval: 1,
      ...(every === "week" ? { weekdays: [weekdayOf(start)] } : {}),
    });
  };
  return (
    <>
      <label>
        Repeat
        <select
          value={repeat === null ? "" : repeat === "custom" ? "custom" : repeat.every}
          onChange={(event) => choose(event.target.value)}
        >
          <option value="">Never</option>
          {Object.entries(UNITS).map(([every, [label]]) => (
            <option key={every} value={every}>
              {label}
            </option>
          ))}
          {repeat === "custom" && <option value="custom">In a special way, set in another app</option>}
        </select>
      </label>
      {repeat !== null && repeat !== "custom" && <RepeatDetails repeat={repeat} start={start} onChange={onChange} />}
    </>
  );
}

function RepeatDetails({
  repeat,
  start,
  onChange,
}: {
  repeat: Repeat;
  start: string;
  onChange: (repeat: Repeat) => void;
}) {
  const { until, count, ...endless } = repeat;
  const ending: Ending = until !== undefined ? "until" : count !== undefined ? "count" : "never";
  const end = (chosen: string) =>
    onChange({
      ...endless,
      ...(chosen === "until" ? { until: start.slice(0, 10) } : chosen === "count" ? { count: TIMES_AT_FIRST } : {}),
    });
  const toggle = (day: Weekday) => {
    const weekdays = WEEKDAYS.filter((each) => (each === day) !== (repeat.weekdays?.includes(each) ?? false));
    if (weekdays.length > 0) onChange({ ...repeat, weekdays });
  };
  return (
    <>
      <div className="pair">
        <label>
          Interval, in {UNITS[repeat.every][1]}
          <input
            type="number"
            min={1}
            max={999}
            value={repeat.interval}
            onChange={(event) => onChange({ ...repeat, interval: Math.max(1, Number(event.target.value)) })}
          />
        </label>
        <label>
          Ends
          <select value={ending} onChange={(event) => end(event.target.value)}>
            <option value="never">Never</option>
            <option value="until">On a day</option>
            <option value="count">After a count</option>
          </select>
        </label>
      </div>
      {repeat.every === "week" && (
        <div className="weekdays" role="group" aria-label="Weekdays">
          {WEEKDAYS.map((day) => (
            <button
              key={day}
              type="button"
              aria-pressed={repeat.weekdays?.includes(day) ?? false}
              onClick={() => toggle(day)}
            >
              {DAY_NAMES[day]}
            </button>
          ))}
        </div>
      )}
      {until !== undefined && (
        <label>
          Last day
          <input
            type="date"
            value={until}
            onChange={(event) => event.target.value && onChange({ ...endless, until: event.target.value })}
          />
        </label>
      )}
      {count !== undefined && (
        <label>
          Number of times
          <input
            type="number"
            min={1}
            max={999}
            value={count}
            onChange={(event) => onChange({ ...endless, count: Math.max(1, Number(event.target.value)) })}
          />
        </label>
      )}
    </>
  );
}
