import { useCallback, useEffect, useRef, useState } from "react";
import { messageOf } from "./useAction.ts";

export function useLoaded<Data>(load: () => Promise<Data>, key: string, changes: number) {
  const [state, setState] = useState<{ key: string; data?: Data; error?: string }>({ key });
  const latest = useRef({ load, key });
  latest.current = { load, key };

  const reload = useCallback(async () => {
    const isCurrent = () => latest.current.key === key;
    try {
      const data = await latest.current.load();
      if (isCurrent()) setState({ key, data });
    } catch (error) {
      if (isCurrent())
        setState((previous) => ({
          key,
          ...(previous.key === key ? { data: previous.data } : {}),
          error: messageOf(error),
        }));
    }
  }, [key]);
  useEffect(() => void reload(), [reload, changes]);

  const isCurrent = state.key === key;
  const change = (update: (data: Data) => Data) =>
    setState((previous) => (previous.data === undefined ? previous : { ...previous, data: update(previous.data) }));
  return { data: isCurrent ? state.data : undefined, error: isCurrent ? state.error : undefined, reload, change };
}
