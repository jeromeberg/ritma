import { useEffect, useRef, useState } from "react";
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

const eventsUrl = (threadIds: string[]) =>
  `/api/events?${new URLSearchParams([...new Set(threadIds)].map((id) => ["thread", id]))}`;

export function useEvents(threadIds: string[], onSignedOut: () => void) {
  const [state, setState] = useState<AppState>();
  const [transcripts, setTranscripts] = useState<Record<string, Transcript>>({});
  const [connected, setConnected] = useState(false);
  const started = useRef(new Set<string>());
  const url = eventsUrl(threadIds);

  useEffect(() => {
    const source = new EventSource(url);
    source.onopen = () => {
      started.current.clear();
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
      const isFirst = !started.current.has(update.threadId);
      started.current.add(update.threadId);
      setTranscripts((known) => ({
        ...known,
        [update.threadId]: (isFirst ? replace : append)(known[update.threadId], update),
      }));
    });
    return () => source.close();
  }, [url, onSignedOut]);

  const loadEarlier = async (threadId: string, until = Infinity) => {
    const oldest = transcripts[threadId]?.messages[0]?.id;
    if (oldest === undefined) return;
    const page = await loadBack(threadId, oldest, until);
    setTranscripts((known) => {
      const current = known[threadId];
      if (!current || current.messages[0]?.id !== oldest) return known;
      const messages = prepend(page.messages, current.messages);
      return { ...known, [threadId]: { ...current, hasEarlier: page.hasEarlier, messages } };
    });
  };

  return { state, connected, loadEarlier, transcripts };
}
