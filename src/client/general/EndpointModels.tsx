import { type FormEvent, useState } from "react";
import type { EndpointModel } from "../../shared/types.ts";
import { api } from "../api.ts";
import { Button, IconButton } from "../ui/Button.tsx";
import { Field, Input } from "../ui/Field.tsx";
import { ErrorNote } from "../ui/Notes.tsx";
import { Switch } from "../ui/Switch.tsx";
import { useUnsavedChanges } from "../unsavedChanges.ts";
import { useAction } from "../useAction.ts";
import type { OnConnections } from "./useConnections.ts";

const NEW_MODEL: EndpointModel = { id: "", context_window: 32_768, max_tokens: 8_192, reasoning: false, images: false };
type ModelProps = { model: EndpointModel; onChange: (model: EndpointModel) => void };

const CAPABILITIES = [
  ["images", "Reads images"],
  ["reasoning", "Can think before answering"],
] as const;

function PriceFields({ model, onChange }: ModelProps) {
  const { price, ...rest } = model;
  const setPrice = (side: "input" | "output", dollars: number) => {
    const next = { input: price?.input ?? NaN, output: price?.output ?? NaN, [side]: dollars };
    onChange(Number.isNaN(next.input) && Number.isNaN(next.output) ? rest : { ...rest, price: next });
  };
  const inputFor = (side: "input" | "output") => (
    <Input
      type="number"
      min={0}
      step="any"
      required={price !== undefined}
      value={price && !Number.isNaN(price[side]) ? price[side] : ""}
      onChange={(event) => setPrice(side, event.target.valueAsNumber)}
    />
  );
  return (
    <>
      <Field label="Input price" hint="Dollars per million tokens. Empty if unknown.">
        {inputFor("input")}
      </Field>
      <Field label="Output price" hint="Dollars per million tokens.">
        {inputFor("output")}
      </Field>
    </>
  );
}

function ModelFields({ model, onChange, onRemove }: ModelProps & { onRemove: (() => void) | undefined }) {
  const setCount = (name: "context_window" | "max_tokens", text: string) =>
    onChange({ ...model, [name]: Number(text) });
  return (
    <li className="grid gap-3 border-l-2 border-line pl-4">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Field label="Model name">
            <Input
              required
              value={model.id}
              placeholder="qwen3.5:4b"
              onChange={(event) => onChange({ ...model, id: event.target.value })}
            />
          </Field>
        </div>
        {onRemove && <IconButton icon="trash" label={`Remove ${model.id || "this model"}`} onClick={onRemove} />}
      </div>
      <div className="grid grid-cols-2 gap-3 max-md:grid-cols-1">
        <Field label="Context window" hint="Tokens the model can read at once.">
          <Input
            type="number"
            min={1}
            required
            value={model.context_window || ""}
            onChange={(event) => setCount("context_window", event.target.value)}
          />
        </Field>
        <Field label="Output limit" hint="Tokens it can write in one answer.">
          <Input
            type="number"
            min={1}
            required
            value={model.max_tokens || ""}
            onChange={(event) => setCount("max_tokens", event.target.value)}
          />
        </Field>
        <PriceFields model={model} onChange={onChange} />
      </div>
      {CAPABILITIES.map(([name, label]) => (
        <div key={name} className="flex items-center gap-2.5">
          <Switch label={label} checked={model[name]} onChange={(checked) => onChange({ ...model, [name]: checked })} />
          <span aria-hidden="true">{label}</span>
        </div>
      ))}
    </li>
  );
}

export function EndpointModels({
  endpointId,
  saved,
  onChange,
}: {
  endpointId: string;
  saved: EndpointModel[];
  onChange: OnConnections;
}) {
  const [models, setModels] = useState(saved);
  const { busy, error, run } = useAction();
  const replace = (index: number, model: EndpointModel) =>
    setModels(models.map((each, position) => (position === index ? model : each)));
  const isSaved = JSON.stringify(models) === JSON.stringify(saved);
  useUnsavedChanges(!isSaved);
  const save = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => onChange(await api.setEndpointModels(endpointId, models)));
  };
  return (
    <details>
      <summary className="text-muted hover:text-ink">
        Edit {saved.length} {saved.length === 1 ? "model" : "models"}
      </summary>
      <form className="mt-3 grid gap-5" onSubmit={save}>
        <ul className="grid gap-5">
          {models.map((model, index) => (
            <ModelFields
              key={index}
              model={model}
              onChange={(next) => replace(index, next)}
              onRemove={
                models.length > 1 ? () => setModels(models.filter((_, position) => position !== index)) : undefined
              }
            />
          ))}
        </ul>
        <ErrorNote>{error}</ErrorNote>
        <div className="flex flex-wrap gap-2">
          <Button icon="plus" onClick={() => setModels([...models, NEW_MODEL])}>
            Add model
          </Button>
          <Button type="submit" variant="primary" disabled={busy || isSaved}>
            Save models
          </Button>
        </div>
      </form>
    </details>
  );
}
