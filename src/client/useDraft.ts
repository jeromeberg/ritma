import { useEffect, useState } from "react";
import { changedFields, mergeEdits } from "./mergeEdits.ts";
import { useAction } from "./useAction.ts";
import { useUnsavedChanges } from "./unsavedChanges.ts";

type Source<T> = { load: () => Promise<T>; save: (changes: Partial<T>) => Promise<T> };

export function useDraft<T extends object>({ load, save: store }: Source<T>, version: unknown) {
  const [saved, setSaved] = useState<T>();
  const [draft, setDraft] = useState<T>();
  const [note, setNote] = useState("");
  const { busy, error, run } = useAction();
  const accept = (values: T) => {
    setSaved(values);
    setDraft(values);
  };
  useEffect(() => void run(async () => accept(await load())), [version]);

  const isChanged = saved !== undefined && draft !== undefined && Object.keys(changedFields(saved, draft)).length > 0;
  useUnsavedChanges(isChanged);
  const change = (values: Partial<T>) => {
    setDraft((current) => current && { ...current, ...values });
    setNote("");
  };
  const save = () =>
    run(async () => {
      if (!saved || !draft) return;
      const latest = await load();
      accept(await store(changedFields(latest, mergeEdits(saved, draft, latest))));
      setNote("Saved");
    });
  return { draft, change, save, isChanged, busy, error, note };
}
