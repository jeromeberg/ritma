import { useRef, useState } from "react";
import type { ToolCall } from "./readParams.ts";

const QUIET_AFTER_CANCEL = 3_000;

export type PendingCall = ToolCall & { decide: (isAllowed: boolean) => void };

export function useCallConfirmation() {
  const [pending, setPending] = useState<PendingCall>();
  const isAsking = useRef(false);
  const quietUntil = useRef(0);
  const confirmCall = (call: ToolCall) =>
    new Promise<void>((resolve, reject) => {
      if (isAsking.current) return reject(new Error("Another call waits for confirmation"));
      if (Date.now() < quietUntil.current) return reject(new Error("The user just cancelled a call"));
      isAsking.current = true;
      const decide = (isAllowed: boolean) => {
        isAsking.current = false;
        setPending(undefined);
        if (isAllowed) return resolve();
        quietUntil.current = Date.now() + QUIET_AFTER_CANCEL;
        reject(new Error("The user cancelled the call"));
      };
      setPending({ ...call, decide });
    });
  return { pending, confirmCall };
}
