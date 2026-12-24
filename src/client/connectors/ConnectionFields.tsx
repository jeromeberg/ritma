import { Field, Input, Select, TextArea } from "../ui/Field.tsx";
import type { ConnectorForm } from "./connectorForm.ts";

type Props = { form: ConnectorForm; onChange: (values: Partial<ConnectorForm>) => void };

const CODE_TEXT = "font-mono text-[0.8125rem]";

function NetworkFields({ form, onChange }: Props) {
  return (
    <>
      <Field
        label="Network"
        hint="A program started with npx downloads itself, so it needs the whole internet. Your local network is never reachable."
      >
        <Select
          value={form.reach}
          onChange={(event) => onChange({ reach: event.target.value as ConnectorForm["reach"] })}
        >
          <option value="none">No network</option>
          <option value="hosts">Only the hosts I list</option>
          <option value="any">The whole internet</option>
        </Select>
      </Field>
      {form.reach === "hosts" && (
        <Field label="Hosts" hint="One per line, with the port.">
          <TextArea
            required
            rows={3}
            placeholder="api.example.com:443"
            spellCheck={false}
            className={CODE_TEXT}
            value={form.hosts}
            onChange={(event) => onChange({ hosts: event.target.value })}
          />
        </Field>
      )}
    </>
  );
}

export function ProgramFields({ form, onChange }: Props) {
  return (
    <>
      <Field label="Command">
        <Input
          required
          placeholder="npx"
          spellCheck={false}
          value={form.command}
          onChange={(event) => onChange({ command: event.target.value })}
        />
      </Field>
      <Field label="Arguments" hint="One per line.">
        <TextArea
          rows={3}
          placeholder={"-y\nsome-mcp-server"}
          spellCheck={false}
          className={CODE_TEXT}
          value={form.args}
          onChange={(event) => onChange({ args: event.target.value })}
        />
      </Field>
      <Field label="Docker image" hint="Leave empty for the standard one, which has Node.js.">
        <Input spellCheck={false} value={form.image} onChange={(event) => onChange({ image: event.target.value })} />
      </Field>
      <NetworkFields form={form} onChange={onChange} />
    </>
  );
}

export function ServiceFields({ form, onChange }: Props) {
  return (
    <>
      <Field label="Address" hint="The address of its MCP server.">
        <Input
          type="url"
          required
          placeholder="https://example.com/mcp"
          spellCheck={false}
          value={form.url}
          onChange={(event) => onChange({ url: event.target.value })}
        />
      </Field>
      <Field label="Transport" hint="Choose SSE only for an older service that says so.">
        <Select value={form.type} onChange={(event) => onChange({ type: event.target.value as "http" | "sse" })}>
          <option value="http">Streamable HTTP</option>
          <option value="sse">SSE</option>
        </Select>
      </Field>
    </>
  );
}
