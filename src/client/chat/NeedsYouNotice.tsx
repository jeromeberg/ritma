import type { ThreadSummary } from "../../shared/types.ts";
import { canContinue, ContinueButton } from "../ContinueButton.tsx";
import { InlineError } from "../ui/Notes.tsx";
import { useAction } from "../useAction.ts";

export function NeedsYouNotice({ thread }: { thread: ThreadSummary }) {
  const action = useAction();
  if (!thread.needsYou) return null;
  const { kind, detail } = thread.needsYou;
  return (
    <div className="mx-auto w-full max-w-184 shrink-0 px-4 pb-3">
      <aside
        role="status"
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-attention-soft px-4 py-3 text-attention"
      >
        <p className="max-h-[30vh] min-w-0 flex-1 overflow-y-auto wrap-anywhere">
          {kind === "question" ? "This thread is waiting for your answer." : detail}
        </p>
        {canContinue(kind) && <ContinueButton thread={thread} kind={kind} action={action} className="text-ink" />}
        <InlineError>{action.error}</InlineError>
      </aside>
    </div>
  );
}
