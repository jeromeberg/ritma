import { useEffect, useState } from "react";
import type { LiveKind } from "../../shared/live.ts";

export type LiveFrame = { data: string; width: number; height: number };

export function useLiveStream(kind: LiveKind, agentId: string) {
  const [frame, setFrame] = useState<LiveFrame>();
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const source = new EventSource(`/api/${kind}/${agentId}/stream`);
    source.onopen = () => setError("");
    source.addEventListener("frame", (event) => setFrame(JSON.parse(event.data)));
    source.addEventListener("url", (event) => setUrl(JSON.parse(event.data).url));
    source.addEventListener("failed", (event) => {
      setError(JSON.parse(event.data).message);
      source.close();
    });
    return () => source.close();
  }, [kind, agentId]);
  return { frame, url, error };
}
