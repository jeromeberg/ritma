import { useState } from "react";

export function useStored<Value>(key: string, initial: Value) {
  const [value, setValue] = useState<Value>(() => JSON.parse(localStorage.getItem(key) ?? "null") ?? initial);
  const store = (next: Value) => {
    localStorage.setItem(key, JSON.stringify(next));
    setValue(next);
  };
  return [value, store] as const;
}
