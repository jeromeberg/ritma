import type { Budget } from "../../shared/agents.ts";
import type { AgentSummary } from "../../shared/types.ts";
import { formatCost } from "../format.ts";
import { Field } from "../ui/Field.tsx";
import { Gauge } from "../ui/Gauge.tsx";
import { SavedInput } from "../ui/SavedInput.tsx";
import { Section } from "./Section.tsx";
import { SettingsForm } from "./SettingsForm.tsx";

const FIELDS: { name: keyof Budget; label: string; hint: string; step: string }[] = [
  {
    name: "cost_per_month",
    label: "Dollars per month",
    hint: "No new work starts once the agent has spent this much.",
    step: "any",
  },
  {
    name: "cost_per_thread",
    label: "Dollars per thread",
    hint: "A thread stops here and asks you whether to continue.",
    step: "any",
  },
  { name: "turns_per_run", label: "Model turns per run", hint: "Stops an agent that goes in circles.", step: "1" },
];

export function LimitsSection({ agent }: { agent: AgentSummary }) {
  return (
    <>
      <Section title="Spending this month">
        <Gauge
          label="Spending this month"
          used={agent.monthCost.dollars}
          limit={agent.monthLimit}
          text={`${formatCost(agent.monthCost)} of $${agent.monthLimit}`}
        />
        {agent.monthCost.hasUnknown && (
          <p className="text-muted">
            Some usage has no known price, so the dollar limits cannot count it. The turn limit still applies.
          </p>
        )}
      </Section>
      <Section title="Limits">
        <SettingsForm agentId={agent.id}>
          {({ draft, change }) => (
            <div className="grid grid-cols-3 gap-4 max-md:grid-cols-1">
              {FIELDS.map(({ name, label, hint, step }) => (
                <Field key={name} label={label} hint={hint}>
                  <SavedInput
                    type="number"
                    required
                    min={0}
                    step={step}
                    value={String(draft.budget[name])}
                    onSave={(text) => change({ budget: { ...draft.budget, [name]: Number(text) } })}
                  />
                </Field>
              ))}
            </div>
          )}
        </SettingsForm>
      </Section>
    </>
  );
}
