import { CLOSE, PLUS } from "../../common/view/drawings.ts";
import type { Agent } from "../../common/view/host.ts";
import { Icon } from "../../common/view/Icon.tsx";
import type { Rule } from "../shared/protocol.ts";

type Props = { agents: Agent[]; rules: Rule[]; onChange: (rules: Rule[]) => void };

const FIELDS: Record<Rule["field"], string> = {
  to: "Recipient contains",
  from: "Sender contains",
  subject: "Subject contains",
};

export function RuleList({ agents, rules, onChange }: Props) {
  const change = (index: number, part: Partial<Rule>) =>
    onChange(rules.map((rule, each) => (each === index ? { ...rule, ...part } : rule)));
  return (
    <fieldset>
      <legend>Who handles new mail</legend>
      <p className="hint">
        The first rule that fits decides. All other new mail goes to every agent chosen above, and one of them can pass
        it on. An agent only wakes up if it has a routine for new mail.
      </p>
      {rules.map((rule, index) => (
        <div className="rule" key={index}>
          <select
            aria-label="Part of the message"
            value={rule.field}
            onChange={(event) => change(index, { field: event.target.value as Rule["field"] })}
          >
            {Object.entries(FIELDS).map(([field, label]) => (
              <option key={field} value={field}>
                {label}
              </option>
            ))}
          </select>
          <input
            aria-label="Text to look for"
            required
            placeholder="invoices@"
            value={rule.text}
            onChange={(event) => change(index, { text: event.target.value })}
          />
          <select
            aria-label="Agent"
            value={rule.agent}
            onChange={(event) => change(index, { agent: event.target.value })}
          >
            {agents.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="quiet square"
            aria-label="Remove rule"
            onClick={() => onChange(rules.filter((_, each) => each !== index))}
          >
            <Icon drawing={CLOSE} />
          </button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...rules, { field: "to", text: "", agent: agents[0]!.id }])}>
        <Icon drawing={PLUS} />
        Add a rule
      </button>
    </fieldset>
  );
}
