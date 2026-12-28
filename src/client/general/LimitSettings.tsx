import type { GeneralOptions } from "../../shared/types.ts";
import { Field } from "../ui/Field.tsx";
import { SavedInput } from "../ui/SavedInput.tsx";
import { OptionGroup } from "./OptionGroup.tsx";
import { type OptionsFields, OptionsForm } from "./OptionsForm.tsx";

type Limits = GeneralOptions["limits"];

type CountInputProps = { value: number; onValue: (value: number) => void; min?: number; step?: string };

const CountInput = ({ value, onValue, min = 1, step }: CountInputProps) => (
  <SavedInput
    type="number"
    required
    min={min}
    step={step}
    value={String(value)}
    onSave={(text) => onValue(Number(text))}
  />
);

function AgentLimitFields({ options, change }: OptionsFields) {
  const { limits } = options;
  const setLimits = (changes: Partial<Limits>) => change({ limits: { ...limits, ...changes } });
  return (
    <OptionGroup title="Agents" hint="These limits apply to all agents together, or to each agent's memory.">
      <Field label="Threads at once" hint="More threads wait until one ends.">
        <CountInput value={limits.running_threads} onValue={(value) => setLimits({ running_threads: value })} />
      </Field>
      <Field label="Memory size" hint="Characters each agent can keep in memory.">
        <CountInput value={limits.memory_characters} onValue={(value) => setLimits({ memory_characters: value })} />
      </Field>
    </OptionGroup>
  );
}

function ContainerFields({ options, change }: OptionsFields) {
  const { container } = options.limits;
  const setContainer = (changes: Partial<Limits["container"]>) =>
    change({ limits: { ...options.limits, container: { ...container, ...changes } } });
  return (
    <OptionGroup title="Containers" hint="What each agent's container may use on this machine.">
      <Field label="Memory" hint="A number with m or g, such as 512m or 2g.">
        <SavedInput required pattern="\d+[mg]" value={container.memory} onSave={(memory) => setContainer({ memory })} />
      </Field>
      <Field label="Processor cores">
        <CountInput min={0.1} step="any" value={container.cpus} onValue={(value) => setContainer({ cpus: value })} />
      </Field>
      <Field label="Processes">
        <CountInput value={container.processes} onValue={(value) => setContainer({ processes: value })} />
      </Field>
    </OptionGroup>
  );
}

export function LimitSettings() {
  return (
    <OptionsForm>
      {(fields) => (
        <div className="divide-y divide-line">
          <AgentLimitFields {...fields} />
          <ContainerFields {...fields} />
        </div>
      )}
    </OptionsForm>
  );
}
