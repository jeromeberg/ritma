import type { ComponentProps } from "react";
import type { GeneralOptions } from "../../shared/types.ts";
import { Field, Input } from "../ui/Field.tsx";
import { OptionGroup } from "./OptionGroup.tsx";
import { type OptionsFields, OptionsForm } from "./OptionsForm.tsx";

type Limits = GeneralOptions["limits"];

function CountInput({
  value,
  onValue,
  ...props
}: { value: number; onValue: (value: number) => void } & Omit<ComponentProps<"input">, "value">) {
  return (
    <Input
      type="number"
      min={1}
      required
      value={value || ""}
      onChange={(event) => onValue(Number(event.target.value))}
      {...props}
    />
  );
}

function AgentLimitFields({ options, onChange }: OptionsFields) {
  const { limits } = options;
  const setLimits = (changes: Partial<Limits>) => onChange({ ...options, limits: { ...limits, ...changes } });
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

function ContainerFields({ options, onChange }: OptionsFields) {
  const { container } = options.limits;
  const setContainer = (changes: Partial<Limits["container"]>) =>
    onChange({ ...options, limits: { ...options.limits, container: { ...container, ...changes } } });
  return (
    <OptionGroup title="Containers" hint="What each agent's container may use on this machine.">
      <Field label="Memory" hint="A number with m or g, such as 512m or 2g.">
        <Input
          required
          pattern="\d+[mg]"
          value={container.memory}
          onChange={(event) => setContainer({ memory: event.target.value })}
        />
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
