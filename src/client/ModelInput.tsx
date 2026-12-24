import { useEffect, useId, useState } from "react";
import type { Connections } from "../shared/types.ts";
import { api } from "./api.ts";
import { isUsable } from "./usableConnection.ts";
import { Input } from "./ui/Field.tsx";

type Props = { value: string; onChange: (value: string) => void; placeholder?: string; required?: boolean };

function usableModels({ anthropic, openai, endpoints }: Connections): string[] {
  return [anthropic, openai, ...endpoints].filter(isUsable).flatMap(({ models }) => models);
}

export function ModelInput({ value, onChange, placeholder, required }: Props) {
  const [models, setModels] = useState<string[]>([]);
  const listId = useId();
  useEffect(
    () =>
      void api
        .connections()
        .then((connections) => setModels(usableModels(connections)))
        .catch(() => undefined),
    [],
  );
  return (
    <>
      <Input
        list={listId}
        required={required}
        placeholder={placeholder}
        value={value}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
      />
      <datalist id={listId}>
        {models.map((model) => (
          <option key={model} value={model} />
        ))}
      </datalist>
    </>
  );
}
