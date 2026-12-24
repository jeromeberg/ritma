import { useEffect, useLayoutEffect, useRef } from "react";
import type { Transcript } from "../useEvents.ts";

const NEAR_BOTTOM_PIXELS = 120;

export function useTargetMessage(target: number | null, { messages, hasEarlier }: Transcript, loadEarlier: () => void) {
  const reached = useRef<number | null>(null);
  useEffect(() => {
    if (target === null || reached.current === target) return;
    const oldest = messages[0]?.id ?? target;
    if (oldest > target && hasEarlier) return loadEarlier();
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
