import { useEffect, useRef, useState } from "react";
import { errorText } from "../shared/errorText.ts";
import { createAutoSave, type Source } from "./autoSave.ts";
import { useUnsavedChanges } from "./unsavedChanges.ts";

export function useAutoSave<T extends object>(source: Source<T>, version: unknown) {
  const [values, setValues] = useState<T>();
  const [waiting, setWaiting] = useState(0);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const autoSave = useRef<ReturnType<typeof createAutoSave<T>>>(undefined);
  useEffect(() => {
    autoSave.current = createAutoSave(source, setValues);
    autoSave.current.load().catch((failure) => setError(errorText(failure)));
  }, [version]);
  useUnsavedChanges(values !== undefined && error !== "");

  const change = async (changes: Partial<T>) => {
    setWaiting((count) => count + 1);
    try {
      await autoSave.current!.change(changes);
      setError("");
      setNote("Saved");
    } catch (failure) {
      setError(errorText(failure));
      setNote("");
    } finally {
      setWaiting((count) => count - 1);
    }
  };
  return { values, change, error, note: waiting > 0 ? "Saving" : note };
}
