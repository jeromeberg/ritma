import type { ComponentProps, FormEvent, ReactNode } from "react";
import type { GeneralOptions } from "../../shared/types.ts";
import { api } from "../api.ts";
import { Button } from "../ui/Button.tsx";
import { Field, Input } from "../ui/Field.tsx";
import { ErrorNote, LoadingNote } from "../ui/Notes.tsx";
import { useDraft } from "../useDraft.ts";

type FormProps = { options: GeneralOptions; onChange: (options: GeneralOptions) => void };
type Limits = GeneralOptions["limits"];

const SOURCE = { load: api.generalOptions, save: api.changeGeneralOptions };
const TIMEZONES = Intl.supportedValuesOf("timeZone");

function Group({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <fieldset aria-label={title} className="grid gap-4 py-5 first:pt-0">
      <div>
        <h2 className="text-base">{title}</h2>
        <p className="mt-0.5 max-w-prose text-muted">{hint}</p>
      </div>
      <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1">{children}</div>
    </fieldset>
  );
}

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

function TimeFields({ options, onChange }: FormProps) {
  const { timezone, night_window: night } = options;
  const setNight = (changes: Partial<typeof night>) => onChange({ ...options, night_window: { ...night, ...changes } });
  return (
    <Group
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
    </Group>
  );
}

function AgentLimitFields({ options, onChange }: FormProps) {
  const { limits } = options;
  const setLimits = (changes: Partial<Limits>) => onChange({ ...options, limits: { ...limits, ...changes } });
  return (
    <Group title="Agents" hint="These limits apply to all agents together, or to each agent's memory.">
      <Field label="Threads at once" hint="More threads wait until one ends.">
        <CountInput value={limits.running_threads} onValue={(value) => setLimits({ running_threads: value })} />
      </Field>
      <Field label="Memory size" hint="Characters each agent can keep in memory.">
        <CountInput value={limits.memory_characters} onValue={(value) => setLimits({ memory_characters: value })} />
      </Field>
    </Group>
  );
}

function ContainerFields({ options, onChange }: FormProps) {
  const { container } = options.limits;
  const setContainer = (changes: Partial<Limits["container"]>) =>
    onChange({ ...options, limits: { ...options.limits, container: { ...container, ...changes } } });
  return (
    <Group title="Containers" hint="What each agent's container may use on this machine.">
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
    </Group>
  );
}

export function LimitSettings() {
  const { draft: options, change, save, isChanged, busy, error } = useDraft<GeneralOptions>(SOURCE, undefined);
  if (!options) return <LoadingNote error={error} />;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void save();
  };
  return (
    <form onSubmit={submit}>
      <div className="divide-y divide-line">
        <TimeFields options={options} onChange={change} />
        <AgentLimitFields options={options} onChange={change} />
        <ContainerFields options={options} onChange={change} />
      </div>
      <div className="grid justify-items-start gap-3">
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" variant="primary" disabled={busy || !isChanged}>
          Save changes
        </Button>
      </div>
    </form>
  );
}
