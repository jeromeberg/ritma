import { type FormEvent, useState } from "react";
import { api } from "../api.ts";
import { Button } from "../ui/Button.tsx";
import { Field, Input } from "../ui/Field.tsx";
import { ErrorNote } from "../ui/Notes.tsx";
import { useAction } from "../useAction.ts";
import type { OnConnections } from "./useConnections.ts";

const EMPTY = { id: "", url: "", models: "", key: "" };
const FIELDS = [
  { name: "id", label: "Name", placeholder: "ollama", type: "text" },
  { name: "url", label: "Address", placeholder: "http://127.0.0.1:11434/v1", type: "url" },
  { name: "models", label: "Models, separated by commas", placeholder: "qwen3.5:4b", type: "text" },
  { name: "key", label: "API key, if it needs one", placeholder: "", type: "password" },
] as const;

export function NewEndpoint({ onChange }: { onChange: OnConnections }) {
  const [values, setValues] = useState(EMPTY);
  const { busy, error, run } = useAction();
  const add = (event: FormEvent) => {
    event.preventDefault();
    const { id, url, key } = values;
    const models = values.models
      .split(",")
      .map((model) => model.trim())
      .filter(Boolean);
    void run(async () => {
      onChange(await api.addEndpoint({ id, url, models, ...(key ? { key } : {}) }));
      setValues(EMPTY);
    });
  };
  return (
    <form aria-label="Add another provider" className="grid gap-4 rounded-xl bg-sunken p-5" onSubmit={add}>
      <div>
        <h2 className="text-base">Add another provider</h2>
        <p className="text-muted">Any service with an OpenAI-compatible API, such as Ollama or OpenRouter.</p>
      </div>
      <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
        {FIELDS.map(({ name, label, placeholder, type }) => (
          <Field key={name} label={label}>
            <Input
              type={type}
              autoComplete="off"
              required={name !== "key"}
              placeholder={placeholder}
              value={values[name]}
              onChange={(event) => setValues({ ...values, [name]: event.target.value })}
            />
          </Field>
        ))}
      </div>
      <ErrorNote>{error}</ErrorNote>
      <Button type="submit" variant="primary" className="justify-self-start" disabled={busy}>
        Add provider
      </Button>
    </form>
  );
}
