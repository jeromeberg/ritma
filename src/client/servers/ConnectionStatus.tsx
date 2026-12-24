import type { McpServer } from "../../shared/mcpServers.ts";
import type { ServerStatus } from "../../shared/types.ts";
import { api, type ServerConnection } from "../api.ts";
import { Button } from "../ui/Button.tsx";
import { ErrorNote } from "../ui/Notes.tsx";
import { useAction } from "../useAction.ts";
import { openSignIn } from "../connectors/openSignIn.ts";

export type Connection = Omit<ServerStatus, "name">;

const LOOKS: Record<Connection["status"], { text: string; dot: string }> = {
  connecting: { text: "Starting", dot: "bg-muted animate-pulse" },
  connected: { text: "Working", dot: "bg-success" },
  failed: { text: "Not working", dot: "bg-danger" },
  needs_sign_in: { text: "Sign in to use it", dot: "bg-attention" },
};

export function StatusLine({
  connection,
  otherwise,
}: {
  connection: Connection | null | undefined;
  otherwise: string;
}) {
  const { text, dot } = connection ? LOOKS[connection.status] : { text: otherwise, dot: "bg-line" };
  return (
    <span role="status" className="inline-flex items-center gap-1.5 text-muted">
      <span className={`size-2 shrink-0 rounded-full ${dot}`} />
      {text}
    </span>
  );
}

const mayUseSignIn = (server: McpServer | undefined) =>
  server !== undefined && server.type !== "local" && Object.keys(server.headers).length === 0;

function SignInActions({
  connectorId,
  agentId,
  status,
}: {
  connectorId: string;
  agentId: string;
  status: Connection["status"];
}) {
  const { busy, error, run } = useAction();
  return (
    <>
      {status === "needs_sign_in" && (
        <Button
          variant="primary"
          icon="external"
          disabled={busy}
          onClick={() => run(() => openSignIn(agentId, connectorId))}
        >
          Sign in
        </Button>
      )}
      {status === "connected" && (
        <Button variant="quiet" disabled={busy} onClick={() => run(() => api.signOutOfConnector(agentId, connectorId))}>
          Sign out
        </Button>
      )}
      <ErrorNote>{error}</ErrorNote>
    </>
  );
}

export function ConnectionActions({
  owner,
  server,
  connection: { status, detail },
}: {
  owner: ServerConnection;
  server: McpServer | undefined;
  connection: Connection;
}) {
  const { busy, error, run } = useAction();
  const { kind, id, agentId } = owner;
  return (
    <>
      {status === "failed" && detail && <ErrorNote>{detail}</ErrorNote>}
      <div className="flex flex-wrap gap-2 empty:hidden">
        {kind === "connector" && agentId && mayUseSignIn(server) && (
          <SignInActions connectorId={id} agentId={agentId} status={status} />
        )}
        {(status === "failed" || status === "needs_sign_in") && (
          <Button icon="refresh" disabled={busy} onClick={() => run(() => api.reconnect(owner))}>
            Reconnect
          </Button>
        )}
      </div>
      <ErrorNote>{error}</ErrorNote>
    </>
  );
}
