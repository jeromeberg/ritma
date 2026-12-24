import { useEffect, useRef, useState } from "react";
import { errorText } from "../shared/errorText.ts";

export function useLoaded<T>(load: () => Promise<T>, version: unknown) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const latest = useRef(0);
  const refresh = async () => {
    const request = ++latest.current;
    setLoading(true);
    try {
      const loaded = await load();
      if (request !== latest.current) return;
      setData(loaded);
      setError("");
    } catch (failure) {
      if (request === latest.current) setError(errorText(failure));
    } finally {
      if (request === latest.current) setLoading(false);
    }
  };
  useEffect(() => void refresh(), [version]);
  useEffect(() => () => void latest.current++, []);
  return { data, error, loading, refresh };
}
