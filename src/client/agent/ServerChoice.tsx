import type { ReactNode } from "react";
import type { AgentIcon } from "../../shared/agents.ts";
import type { McpServer, ServerKind } from "../../shared/mcpServers.ts";
import type { AgentSummary } from "../../shared/types.ts";
import { api } from "../api.ts";
import { Avatar } from "../Avatar.tsx";
import { ConnectionActions, StatusLine } from "../servers/ConnectionStatus.tsx";
import { Switch } from "../ui/Switch.tsx";
import { ServerTools } from "./ServerTools.tsx";
import type { useAgentServers } from "./useAgentServers.ts";

export type Choice = {
  kind: ServerKind;
  id: string;
  name: string;
  description: string;
  icon: AgentIcon;
  enabled: boolean;
  server?: McpServer;
  access: string;
};
type Props = {
  agent: AgentSummary;
  choice: Choice;
  isChosen: boolean;
  page: ReactNode;
  agentServers: ReturnType<typeof useAgentServers>;
};

function OffForEveryone({ isChosen, page }: Pick<Props, "isChosen" | "page">) {
  return (
    <p className="text-muted">
      Off for everyone. Turn it on in the {page}.{isChosen && " This agent then gets it back."}
    </p>
  );
}

export function ServerChoice({
  agent,
  choice,
  isChosen,
  page,
  agentServers: { data, busy, act, setPermission },
}: Props) {
  const { kind, id, name, description, icon, enabled, server, access } = choice;
  const isOn = enabled && isChosen;
  const connection = isOn ? agent.servers.find((status) => status.name === id) : undefined;
  return (
    <li className="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-xl border border-line px-4 py-3">
      <div className="flex items-start gap-3">
        <Avatar icon={icon} color="slate" />
        <div className="min-w-0 flex-1">
          <h3 className="wrap-anywhere">{name}</h3>
          {description && <p className="text-muted wrap-anywhere">{description}</p>}
          {enabled ? (
            <StatusLine connection={connection} otherwise={isOn ? "On" : "Off for this agent"} />
          ) : (
            <OffForEveryone isChosen={isChosen} page={page} />
          )}
        </div>
        <Switch
          label={`Use ${name}`}
          checked={isOn}
          disabled={busy || !enabled}
          onChange={(value) => void act(() => api.enableForAgent(agent.id, kind, id, value))}
        />
      </div>
      {!isOn && enabled && <p className="text-xs text-muted wrap-anywhere">{access}</p>}
      {connection && (
        <ConnectionActions owner={{ kind, id, agentId: agent.id }} server={server} connection={connection} />
      )}
      {isOn && data && (
        <ServerTools
          choice={choice}
          tools={data.tools[id] ?? []}
          permissions={data.permissions}
          disabled={busy}
          onChange={setPermission}
        />
      )}
    </li>
  );
}
