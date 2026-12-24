import type { ConnectorSummary } from "../../shared/connectors.ts";
import type { AgentSummary } from "../../shared/types.ts";
import { openSignIn } from "../connectors/openSignIn.ts";
import { Button } from "../ui/Button.tsx";
import { ErrorNote } from "../ui/Notes.tsx";
import { useAction } from "../useAction.ts";

export function ConnectorSignIn({
  agent,
  connector: { id, name },
}: {
  agent: AgentSummary;
  connector: ConnectorSummary;
}) {
  const { busy, error, run } = useAction();
  return (
    <section className="grid min-w-0 gap-3">
      <p className="font-medium wrap-anywhere">
        {agent.name} needs you to sign in to the connector {name}
      </p>
      <Button
        variant="primary"
        className="justify-self-start"
        disabled={busy}
        onClick={() => run(() => openSignIn(agent.id, id))}
      >
        Sign in
      </Button>
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}
