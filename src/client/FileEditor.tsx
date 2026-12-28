import { useEffect, useState } from "react";
import { Button } from "./ui/Button.tsx";
import { TextArea } from "./ui/Field.tsx";
import { ErrorNote } from "./ui/Notes.tsx";
import { useAction } from "./useAction.ts";
import { confirmLeaving, useUnsavedChanges } from "./unsavedChanges.ts";

type Props = {
  label: string;
  isProse: boolean;
  autoSaves?: boolean;
  placeholder: string;
  load: () => Promise<string>;
  save: (base: string, text: string) => Promise<unknown>;
};

export function FileEditor({ label, isProse, autoSaves = false, placeholder, load, save }: Props) {
  const [saved, setSaved] = useState<string>();
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const { busy, error, run } = useAction();
  const isChanged = saved !== undefined && text !== saved;
  const savesItself = autoSaves && !isFocused && !error;
  useUnsavedChanges(isChanged && !savesItself);
  const reload = () =>
    run(async () => {
      const current = await load();
      setSaved(current);
      setText(current);
      setNote("");
    });
  useEffect(() => void reload(), []);
  const saveText = () =>
    run(async () => {
      await save(saved ?? "", text);
      setSaved(text);
      setNote("Saved");
    });
  const shouldSave = savesItself && isChanged && !busy;
  useEffect(() => {
    if (shouldSave) void saveText();
  }, [shouldSave]);
  const hasButtons = !autoSaves || error !== "";
  return (
    <div className="grid gap-3">
      <TextArea
        aria-label={label}
        spellCheck={isProse}
        disabled={saved === undefined}
        value={text}
        placeholder={placeholder}
        className="field-sizing-content min-h-60 max-h-[65dvh] font-mono text-[0.8125rem] leading-relaxed"
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        onChange={(event) => {
          setText(event.target.value);
          setNote("");
        }}
      />
      <ErrorNote>{error}</ErrorNote>
      <div className="flex items-center justify-end gap-2">
        <span className="mr-auto text-xs text-muted" role="status">
          {note || `${text.length} characters`}
        </span>
        {hasButtons && (
          <>
            <Button disabled={busy} onClick={() => confirmLeaving() && void reload()}>
              Reload
            </Button>
            <Button variant="primary" disabled={busy || !isChanged} onClick={saveText}>
              Save
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
