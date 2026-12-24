import type { NeedsYou, ThreadSummary } from "../shared/types.ts";
import { api } from "./api.ts";
import { Button } from "./ui/Button.tsx";
import type { useAction } from "./useAction.ts";

type Props = {
  thread: ThreadSummary;
  kind: NeedsYou["kind"];
  action: ReturnType<typeof useAction>;
  variant?: "primary";
  className?: string;
};

export const canContinue = (kind: NeedsYou["kind"]) => kind === "budget" || kind === "error";

export function ContinueButton({ thread, kind, action, ...appearance }: Props) {
  return (
    <Button {...appearance} disabled={action.busy} onClick={() => action.run(() => api.act(thread.id, "continue"))}>
      {kind === "error" ? "Try again" : "Continue"}
    </Button>
  );
}
