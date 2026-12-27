import { useCallback, useEffect, useRef, useState } from "react";
import type { AppState, LiveState, Message, ThreadUpdate } from "../shared/types.ts";
import { api } from "./api.ts";

type MessagePage = Pick<Transcript, "messages" | "hasEarlier">;

export type Transcript = { threadId: string; messages: Message[]; hasEarlier: boolean; live: LiveState };

function append(current: Transcript | undefined, update: ThreadUpdate): Transcript {
  if (!current) return update;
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

function replace(current: Transcript | undefined, update: ThreadUpdate): Transcript {
  const oldest = update.messages[0]?.id ?? Infinity;
  if (!current || !current.messages.some(({ id }) => id === oldest)) return update;
  return { ...update, hasEarlier: current.hasEarlier, messages: prepend(current.messages, update.messages) };
}

async function loadBack(threadId: string, before: number, until: number): Promise<MessagePage> {
  const page = await api.earlier(threadId, before);
  const oldest = page.messages[0]?.id;
  if (oldest === undefined) return { ...page, hasEarlier: false };
  if (!page.hasEarlier || oldest <= until) return page;
  const earlier = await loadBack(threadId, oldest, until);
  return { ...earlier, messages: [...earlier.messages, ...page.messages] };
}

export function useEvents(threadId: string | undefined, onSignedOut: () => void) {
  const [state, setState] = useState<AppState>();
  const [transcripts, setTranscripts] = useState<Record<string, Transcript>>({});
  const transcript = threadId ? transcripts[threadId] : undefined;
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
      const isFirst = starting.current;
      starting.current = false;
      setTranscripts((known) => ({
        ...known,
        [update.threadId]: (isFirst ? replace : append)(known[update.threadId], update),
      }));
    });
    return () => source.close();
  }, [threadId, onSignedOut]);

  const loadEarlier = useCallback(
    async (until = Infinity) => {
      const oldest = transcript?.messages[0]?.id;
      if (!transcript || oldest === undefined) return;
      const page = await loadBack(transcript.threadId, oldest, until);
      setTranscripts((known) => {
        const current = known[transcript.threadId] ?? transcript;
        if (current.messages[0]?.id !== oldest) return known;
        const messages = prepend(page.messages, current.messages);
        return { ...known, [transcript.threadId]: { ...current, hasEarlier: page.hasEarlier, messages } };
      });
    },
    [transcript],
  );

  return { state, connected, loadEarlier, transcript };
}
