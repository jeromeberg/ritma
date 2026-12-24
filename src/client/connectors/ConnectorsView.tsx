import { useState } from "react";
import type { AppState } from "../../shared/types.ts";
import { api } from "../api.ts";
import { Button } from "../ui/Button.tsx";
import { EmptyNote, ErrorNote } from "../ui/Notes.tsx";
import { Page } from "../ui/Page.tsx";
import { useLoaded } from "../useLoaded.ts";
import { ConnectorDialog, type ConnectorToEdit } from "./ConnectorDialog.tsx";
import { ConnectorRow } from "./ConnectorRow.tsx";

export function ConnectorsView({ state: { connectors, plugins, agents } }: { state: AppState }) {
  const [editing, setEditing] = useState<ConnectorToEdit>();
  const secrets = useLoaded(api.secrets, connectors.map(({ id }) => id).join());
  const takenIds = [...connectors, ...plugins].map(({ id }) => id);
  const add = (
    <div className="flex flex-wrap gap-2">
      <Button icon="plus" onClick={() => setEditing("service")}>
        Connect a service
      </Button>
      <Button icon="plus" onClick={() => setEditing("program")}>
        Add a program
      </Button>
    </div>
  );
  return (
    <Page
      title="Connectors"
      lead="Connectors link your agents to services and programs outside this app, through MCP."
      actions={connectors.length > 0 && add}
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-7">
        <ErrorNote>{secrets.error}</ErrorNote>
        {connectors.length === 0 && (
          <EmptyNote action={add}>
            No connectors yet. Connect a service that has an MCP server, or add an MCP program that runs here.
          </EmptyNote>
        )}
        {connectors.length > 0 && (
          <ul aria-label="Connectors" className="divide-y divide-line">
            {connectors.map((connector) => (
              <ConnectorRow
                key={connector.id}
                connector={connector}
                users={agents.filter((agent) => agent.connectors.includes(connector.id))}
                secrets={secrets.data ?? []}
                onKeySaved={secrets.refresh}
                onEdit={() => setEditing(connector)}
              />
            ))}
          </ul>
        )}
      </div>
      {editing && (
        <ConnectorDialog
          editing={editing}
          takenIds={takenIds}
          secrets={secrets.data ?? []}
          onSaved={secrets.refresh}
          onClose={() => setEditing(undefined)}
        />
      )}
    </Page>
  );
}
