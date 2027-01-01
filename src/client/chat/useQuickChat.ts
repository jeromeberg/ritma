import { useEffect, useState } from "react";
import type { Place } from "../useLocation.ts";

export type QuickChatState = ReturnType<typeof useQuickChat>;

export function useQuickChat(place: Place) {
  const [open, setOpen] = useState(false);
  const [wasOpened, setWasOpened] = useState(false);
  const [threadId, setThreadId] = useState<string>();
  const placeKey = JSON.stringify(place);
  useEffect(() => setOpen(false), [placeKey]);
  return {
    open,
    wasOpened,
    threadId,
    show: () => {
      setOpen(true);
      setWasOpened(true);
    },
    close: () => setOpen(false),
    choose: setThreadId,
    startNew: () => setThreadId(undefined),
  };
}
