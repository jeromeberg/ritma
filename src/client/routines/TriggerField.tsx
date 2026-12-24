import type { PluginSummary } from "../../shared/plugins.ts";
import { describeTrigger, eventTrigger } from "../../shared/routines.ts";
import type { AgentSummary, RoutineInput } from "../../shared/types.ts";
import { Field, Select } from "../ui/Field.tsx";
import { ScheduleField } from "./ScheduleField.tsx";

export const DEFAULT_SCHEDULE = "0 8 * * 1-5";
const ON_SCHEDULE = "";

type Trigger = Pick<RoutineInput, "schedule" | "on">;
type Props = Trigger & {
  agent: AgentSummary | undefined;
  plugins: PluginSummary[];
  onChange: (trigger: Trigger) => void;
};

const triggersFor = (agent: AgentSummary | undefined, plugins: PluginSummary[]) =>
  plugins
    .filter(({ id, enabled }) => enabled && agent?.plugins.includes(id))
    .flatMap(({ id, events }) => events.map((event) => eventTrigger(id, event)));

export function TriggerField({ schedule, on, agent, plugins, onChange }: Props) {
  const triggers = [...new Set([...triggersFor(agent, plugins), ...(on ? [on] : [])])];
  const select = (trigger: string) =>
    onChange(trigger === ON_SCHEDULE ? { schedule: DEFAULT_SCHEDULE, on: null } : { schedule: null, on: trigger });
  return (
    <>
      {triggers.length > 0 && (
        <Field label="Starts">
          <Select value={on ?? ON_SCHEDULE} onChange={(event) => select(event.target.value)}>
            <option value={ON_SCHEDULE}>On a schedule</option>
            {triggers.map((trigger) => (
              <option key={trigger} value={trigger}>
                {describeTrigger(trigger, plugins)}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {schedule !== null && (
        <ScheduleField value={schedule} onChange={(next) => onChange({ schedule: next, on: null })} />
      )}
    </>
  );
}
