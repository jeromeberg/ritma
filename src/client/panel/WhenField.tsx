import type { When } from "../../shared/types.ts";
import { Input, Select } from "../ui/Field.tsx";

export type WhenChoice = { kind: "now" | "tonight" | "at"; time: string };
export const RIGHT_NOW: WhenChoice = { kind: "now", time: "" };

export function toWhen({ kind, time }: WhenChoice): When {
  if (kind !== "at") return { kind };
  if (!time) throw new Error("Choose a time");
  return { kind, time: new Date(time).getTime() };
}

export function WhenField({ value, onChange }: { value: WhenChoice; onChange: (value: WhenChoice) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Select
        aria-label="When"
        value={value.kind}
        onChange={(event) => onChange({ ...value, kind: event.target.value as WhenChoice["kind"] })}
        className="flex-1"
      >
        <option value="now">Now</option>
        <option value="tonight">Tonight</option>
        <option value="at">At a time</option>
      </Select>
      {value.kind === "at" && (
        <Input
          type="datetime-local"
          aria-label="Time"
          value={value.time}
          onChange={(event) => onChange({ ...value, time: event.target.value })}
          className="flex-1"
        />
      )}
    </div>
  );
}
