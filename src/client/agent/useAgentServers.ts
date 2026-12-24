import { useEffect, useState } from "react";
import type { Permission } from "../../shared/agents.ts";
import type { ToolLists } from "../../shared/mcpServers.ts";
import type { AgentSummary } from "../../shared/types.ts";
import { api } from "../api.ts";
import { useAction } from "../useAction.ts";

type ServerData = { tools: ToolLists; permissions: Record<string, Permission> };

async function loadServers(agentId: string): Promise<ServerData> {
  const [tools, { permissions }] = await Promise.all([api.serverTools(agentId), api.settings(agentId)]);
  return { tools, permissions };
}

export function useAgentServers({ id, servers, plugins, connectors }: AgentSummary) {
  const [data, setData] = useState<ServerData>();
  const { busy, error, run } = useAction();
  const load = async () => setData(await loadServers(id));
  useEffect(() => void run(load), [id, JSON.stringify([servers, plugins, connectors])]);
  const act = (work: () => Promise<unknown>) =>
    run(async () => {
      await work();
      await load();
    });
  const setPermission = (pattern: string, permission: Permission | undefined) =>
    act(async () => {
      const { [pattern]: _replaced, ...others } = (await api.settings(id)).permissions;
      await api.changeSettings(id, { permissions: permission ? { ...others, [pattern]: permission } : others });
    });
  return { data, busy, error, act, setPermission };
}
