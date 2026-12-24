import { Field, Select } from "./ui/Field.tsx";

type Props = { agents: { id: string; name: string }[]; value: string; onChange: (agentId: string) => void };

export function AgentSelect({ agents, value, onChange }: Props) {
  return (
    <Field label="Agent">
      <Select value={value} onChange={(event) => onChange(event.target.value)}>
        {agents.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </Select>
    </Field>
  );
}
