import type { ConnectorSummary } from "../../shared/connectors.ts";
import type { AgentSummary, SecretState } from "../../shared/types.ts";
import { api } from "../api.ts";
import { Avatar } from "../Avatar.tsx";
import { ConnectionActions, StatusLine } from "../servers/ConnectionStatus.tsx";
import { describeNetwork } from "../servers/serverFacts.ts";
import { ServerKeys } from "../servers/ServerKeys.tsx";
import { AgentLink, NOT_USED } from "../servers/UsedBy.tsx";
import { Button } from "../ui/Button.tsx";
import { ConfirmButton } from "../ui/ConfirmButton.tsx";
import { ErrorNote } from "../ui/Notes.tsx";
import { Switch } from "../ui/Switch.tsx";
import { useAction } from "../useAction.ts";

type Props = {
  connector: ConnectorSummary;
  users: AgentSummary[];
  secrets: SecretState[];
  onKeySaved: () => void;
  onEdit: () => void;
};

function AgentConnection({ agent, connector: { id, server } }: { agent: AgentSummary; connector: ConnectorSummary }) {
  const connection = agent.servers.find(({ name }) => name === id);
  return (
    <li className="grid gap-2">
      <span className="flex flex-wrap items-center gap-x-3">
        <AgentLink agent={agent} section="connectors" />
        <StatusLine connection={connection} otherwise="Off" />
      </span>
      {connection && (
        <ConnectionActions
          owner={{ kind: "connector", id, agentId: agent.id }}
          server={server}
          connection={connection}
        />
      )}
    </li>
  );
}

function Users({ users, connector }: Pick<Props, "users" | "connector">) {
  if (users.length === 0) return NOT_USED;
  return (
    <ul aria-label={`Agents that use ${connector.name}`} className="grid gap-2">
      {users.map((agent) => (
        <AgentConnection key={agent.id} agent={agent} connector={connector} />
      ))}
    </ul>
  );
}

export function ConnectorRow({ connector, users, secrets, onKeySaved, onEdit }: Props) {
  const { id, name, description, enabled, server } = connector;
  const { busy, error, run } = useAction();
  return (
    <li className="flex gap-3 py-5 first:pt-0">
      <Avatar icon={connector.icon} color="slate" />
      <div className="grid min-w-0 flex-1 gap-2">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="wrap-anywhere">{name}</h3>
            {description && <p className="text-muted wrap-anywhere">{description}</p>}
          </div>
          <Switch
            label={enabled ? `Turn off ${name}` : `Turn on ${name}`}
            checked={enabled}
            disabled={busy}
            onChange={(value) => void run(() => api.enableConnector(id, value))}
          />
        </div>
        <p className="wrap-anywhere">{describeNetwork(server)}.</p>
        <Users users={users} connector={connector} />
        <ServerKeys server={server} secrets={secrets} onSaved={onKeySaved} />
        <div className="flex flex-wrap items-center gap-2">
          <Button icon="edit" aria-label={`Edit ${name}`} onClick={onEdit}>
            Edit
          </Button>
          <ConfirmButton
            label="Remove"
            fullLabel={`Remove ${name}`}
            question={`Remove ${name}? Agents lose it, its permission rules and its sign-ins. Saved keys stay.`}
            disabled={busy}
            onConfirm={() => void run(() => api.removeConnector(id))}
          />
        </div>
        <ErrorNote>{error}</ErrorNote>
      </div>
    </li>
  );
}
