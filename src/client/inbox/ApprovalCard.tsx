import type { AgentSummary, Approval } from "../../shared/types.ts";
import { api } from "../api.ts";
import { Arguments } from "../Arguments.tsx";
import { Difference } from "../Difference.tsx";
import { Button } from "../ui/Button.tsx";
import { ErrorNote } from "../ui/Notes.tsx";
import { useAction } from "../useAction.ts";

function ChangeRequest({ approval }: { approval: Approval }) {
  return (
    <>
      <Difference text={approval.detail} />
      <details>
        <summary className="text-xs text-muted hover:text-ink">Show the exact arguments</summary>
        <div className="mt-2">
          <Arguments values={approval.arguments} />
        </div>
      </details>
    </>
  );
}

function CallRequest({ approval }: { approval: Approval }) {
  return (
    <>
      {approval.detail && <p className="whitespace-pre-wrap wrap-anywhere">{approval.detail}</p>}
      <Arguments values={approval.arguments} />
    </>
  );
}

export function ApprovalCard({
  approval,
  agent,
  origin,
}: {
  approval: Approval;
  agent?: AgentSummary;
  origin?: string;
}) {
  const { busy, error, run } = useAction();
  const answer = (allow: boolean) => run(() => api.answer(approval.id, allow));
  const isChange = approval.detail.startsWith("--- ");
  return (
    <section
      data-color={agent?.color}
      aria-label={`Approve ${approval.tool}`}
      className="grid min-w-0 gap-3 rounded-xl bg-attention-soft p-4"
    >
      <header>
        <p className="font-medium wrap-anywhere">
          {agent?.name ?? "The agent"} wants to use <code>{approval.tool}</code>
          {approval.source && ` of the ${approval.source}`}
        </p>
        {origin && <p className="text-xs text-muted">{origin}</p>}
      </header>
      {isChange ? <ChangeRequest approval={approval} /> : <CallRequest approval={approval} />}
      <ErrorNote>{error}</ErrorNote>
      <footer className="flex flex-wrap gap-2">
        <Button variant="primary" disabled={busy} onClick={() => answer(true)}>
          Allow once
        </Button>
        {approval.canAlwaysAllow && (
          <Button
            disabled={busy}
            title={`Allows this call and adds the rule ${approval.tool}: allow to the agent's permissions`}
            onClick={() => run(() => api.alwaysAllow(approval.id))}
          >
            Always allow
          </Button>
        )}
        <Button disabled={busy} onClick={() => answer(false)}>
          Deny
        </Button>
      </footer>
    </section>
  );
}
