import { type FormEvent, useState } from "react";
import { api } from "./api.ts";
import { Button } from "./ui/Button.tsx";
import { Input } from "./ui/Field.tsx";
import { ErrorNote } from "./ui/Notes.tsx";
import { useAction } from "./useAction.ts";

type Props = {
  name: string;
  label: string;
  placeholder: string;
  variant?: "primary" | "secondary";
  onSaved?: () => void;
};

export function SecretInput({ name, label, placeholder, variant, onSaved }: Props) {
  const [value, setValue] = useState("");
  const { busy, error, run } = useAction();
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!(await run(() => api.setSecret(name, value)))) return;
    setValue("");
    onSaved?.();
  };
  return (
    <form className="grid min-w-0 gap-2" onSubmit={save}>
      <div className="flex flex-wrap gap-2">
        <Input
          type="password"
          autoComplete="off"
          aria-label={label}
          placeholder={placeholder}
          className="min-w-0 flex-1 basis-56"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
        <Button type="submit" variant={variant} disabled={busy || !value}>
          Save key
        </Button>
      </div>
      <ErrorNote>{error}</ErrorNote>
    </form>
  );
}
