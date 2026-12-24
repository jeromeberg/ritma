import { useCallback, useEffect, useRef, useState } from "react";
import type { AppState, LiveState, Message, ThreadUpdate } from "../shared/types.ts";
import { api } from "./api.ts";

export type Transcript = { threadId: string; messages: Message[]; hasEarlier: boolean; live: LiveState };

function append(current: Transcript | undefined, update: ThreadUpdate): Transcript {
  if (current?.threadId !== update.threadId) return update;
  const newest = current.messages.at(-1)?.id ?? 0;
  const added = update.messages.filter((message) => message.id > newest);
  return {
    ...current,
    live: update.live,
    messages: added.length > 0 ? [...current.messages, ...added] : current.messages,
  };
}

function prepend(earlier: Message[], current: Message[]): Message[] {
  const oldest = current[0]?.id ?? Infinity;
  return [...earlier.filter(({ id }) => id < oldest), ...current];
}

export function useEvents(threadId: string | undefined, onSignedOut: () => void) {
  const [state, setState] = useState<AppState>();
  const [transcript, setTranscript] = useState<Transcript>();
  const [connected, setConnected] = useState(false);
  const starting = useRef(true);

  useEffect(() => {
    const source = new EventSource(`/api/events${threadId ? `?thread=${threadId}` : ""}`);
    source.onopen = () => {
      starting.current = true;
      setConnected(true);
    };
    source.onerror = () => {
      setConnected(false);
      api
        .session()
        .then(({ signedIn }) => signedIn || onSignedOut())
        .catch(() => undefined);
    };
    source.addEventListener("state", (event) => setState(JSON.parse(event.data)));
    source.addEventListener("thread", (event) => {
      const update = JSON.parse(event.data) as ThreadUpdate;
      const replace = starting.current;
      starting.current = false;
      setTranscript((current) => (replace ? update : append(current, update)));
    });
    return () => source.close();
  }, [threadId, onSignedOut]);

  const loadEarlier = useCallback(async () => {
    const oldest = transcript?.messages[0]?.id;
    if (!transcript || oldest === undefined) return;
    const page = await api.earlier(transcript.threadId, oldest);
    setTranscript((current) =>
      current?.threadId === transcript.threadId
        ? { ...current, hasEarlier: page.hasEarlier, messages: prepend(page.messages, current.messages) }
        : current,
    );
  }, [transcript]);

  return { state, connected, loadEarlier, transcript: transcript?.threadId === threadId ? transcript : undefined };
}
