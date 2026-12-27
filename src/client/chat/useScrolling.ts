import { useEffect, useLayoutEffect, useRef } from "react";
import type { Transcript } from "../useEvents.ts";

const NEAR_BOTTOM_PIXELS = 120;

export function useTargetMessage(
  target: number | null,
  { messages, hasEarlier }: Transcript,
  loadEarlier: (until: number) => void,
) {
  const reached = useRef<number | null>(null);
  useEffect(() => {
    const oldest = messages[0]?.id ?? 0;
    const isMissing = target !== null && oldest > target && hasEarlier;
    if (target === null || isMissing) reached.current = null;
    if (isMissing) return loadEarlier(target);
    if (reached.current === target) return;
    document.getElementById(`message-${target}`)?.scrollIntoView({ block: "center" });
    reached.current = target;
  }, [target, messages, hasEarlier]);
}

export function useStickToBottom(transcript: Transcript, targetMessage: number | null) {
  const container = useRef<HTMLDivElement>(null);
  const sticking = useRef(true);
  const thread = useRef("");
  useLayoutEffect(() => {
    if (thread.current !== transcript.threadId) sticking.current = targetMessage === null;
    thread.current = transcript.threadId;
    const element = container.current;
    if (element && sticking.current) element.scrollTop = element.scrollHeight;
  }, [transcript]);
  const onScroll = () => {
    const element = container.current;
    if (element)
      sticking.current = element.scrollHeight - element.scrollTop - element.clientHeight < NEAR_BOTTOM_PIXELS;
  };
  return { container, onScroll };
}
