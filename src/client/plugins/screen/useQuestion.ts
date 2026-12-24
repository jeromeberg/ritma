import { useRef, useState } from "react";
import type { ToolCall } from "./readParams.ts";

const QUIET_AFTER_CANCEL = 3_000;

export type Question =
  { kind: "call"; call: ToolCall } | { kind: "link"; address: string } | { kind: "thread"; task: string };
export type PendingQuestion = Question & { decide: (isAllowed: boolean) => void };

export function useQuestion() {
  const [pending, setPending] = useState<PendingQuestion>();
  const isAsking = useRef(false);
  const quietUntil = useRef(0);
  const ask = (question: Question) =>
    new Promise<void>((resolve, reject) => {
      if (isAsking.current) return reject(new Error("The user is still deciding about something else"));
      if (Date.now() < quietUntil.current) return reject(new Error("The user just cancelled something"));
      isAsking.current = true;
      const decide = (isAllowed: boolean) => {
        isAsking.current = false;
        setPending(undefined);
        if (isAllowed) return resolve();
        quietUntil.current = Date.now() + QUIET_AFTER_CANCEL;
        reject(new Error("The user cancelled it"));
      };
      setPending({ ...question, decide });
    });
  return { pending, ask };
}
