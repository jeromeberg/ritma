import { type ComponentProps, useState } from "react";
import { isEnterKey } from "../submitKey.ts";
import { useUnsavedChanges } from "../unsavedChanges.ts";
import { Input } from "./Field.tsx";
import { InlineError } from "./Notes.tsx";

type Props = Omit<ComponentProps<"input">, "value" | "onChange" | "onBlur" | "onKeyDown"> & {
  value: string;
  onSave: (value: string) => void;
};

export function SavedInput({ value, onSave, ...props }: Props) {
  const [edited, setEdited] = useState<string>();
  const [problem, setProblem] = useState("");
  const isChanged = edited !== undefined && edited !== value;
  useUnsavedChanges(isChanged);
  const save = (input: HTMLInputElement) => {
    setProblem(input.validationMessage);
    if (!input.validity.valid) return;
    if (isChanged) onSave(edited);
    setEdited(undefined);
  };
  return (
    <>
      <Input
        {...props}
        value={edited ?? value}
        aria-invalid={problem !== ""}
        onChange={(event) => setEdited(event.target.value)}
        onBlur={(event) => save(event.currentTarget)}
        onKeyDown={(event) => {
          if (isEnterKey(event)) save(event.currentTarget);
        }}
      />
      <InlineError className="text-xs">{problem}</InlineError>
    </>
  );
}
