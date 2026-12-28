import { type RemoteServer, type ToolLists, YOU } from "../../shared/mcpServers.ts";
import type { PluginSummary, ViewToolResult } from "../../shared/plugins.ts";
import type { McpTool, ServerStatus } from "../../shared/types.ts";
import type { App } from "../app.ts";
import type { AgentConfig } from "../config/schema.ts";
import { UserError } from "../errors.ts";
import { isEnabled, requirePlugin } from "../plugins/usage.ts";
import { callFromView } from "../plugins/viewCall.ts";
import type { ToolDefinition } from "../runtime/types.ts";
import { agentTools, type FileExchange } from "./agentTools.ts";
import { connectionKey, connectServer, type ServerConnection } from "./connection.ts";
import type { PluginEvent } from "./pluginEvents.ts";
import { keyOf, openSignInStore, type ServerOwner } from "./signInStore.ts";
import { createSignIns, type SignInAnswer } from "./signIns.ts";
import {
  agentsUsing,
  isShared,
  isUsedBy,
  ownersOf,
  requireSource,
  type ServerSource,
  sourcesFor,
  sourcesOf,
} from "./sources.ts";
import { describeAgentTools } from "./toolList.ts";
import type { ServerHost } from "./transport.ts";

export type McpConnections = {
  sync(): void;
  tools(agentId: string, files: FileExchange): ToolDefinition[];
  toolLists(agentId: string): ToolLists;
  statuses(agentId: string): ServerStatus[];
  summary(pluginId: string): Pick<PluginSummary, "connection" | "changes">;
  agentTools(pluginId: string): McpTool[];
  callFromView(
    pluginId: string,
    tool: string,
    args: Record<string, unknown>,
    signal: AbortSignal,
  ): Promise<ViewToolResult>;
  reconnect(owner: ServerOwner): Promise<void>;
  startSignIn(owner: ServerOwner, origin: string): Promise<string>;
  finishSignIn(answer: SignInAnswer): Promise<void>;
  signOut(owner: ServerOwner): Promise<void>;
  forget(id: string): void;
  forgetAgent(agentId: string): void;
  deleteData(pluginId: string): Promise<void>;
  ready(): Promise<unknown>;
  close(): Promise<void>;
};

export function createMcpConnections(
  app: App,
  signInFile: string,
  onToolsChange: (agentIds: string[]) => void,
  onEvent: (pluginId: string, event: PluginEvent) => void,
): McpConnections {
  const connections = new Map<string, ServerConnection>();
  const changes = new Map<string, number>();
  const signInStore = openSignInStore(signInFile);
  const signIns = createSignIns(signInStore);

  const hostOf = (owner: string): ServerHost => ({
    owner,
    isTrial: false,
    containers: app.containers,
    secrets: app.secrets,
    limits: app.config.global.limits.container,
    signIns: signInStore,
  });

  const countChange = (pluginId: string) => {
    changes.set(pluginId, (changes.get(pluginId) ?? 0) + 1);
    app.changed();
  };

  const audienceOf = (owner: string, source: ServerSource) =>
    owner !== YOU ? [owner] : isShared(source) ? agentsUsing(app.config, source) : [];

  const reportDeclared = ({ id, plugin }: ServerSource, event: PluginEvent) => {
    if (plugin?.manifest.events.includes(event.event)) onEvent(id, event);
  };

  const connect = (owner: string, source: ServerSource): ServerConnection => {
    const current = connections.get(keyOf({ owner, id: source.id }));
    const isReusable = current?.key === connectionKey(source, app.secrets) && current.status().status !== "failed";
    if (isReusable) return current;
    return connectServer(source, hostOf(owner), {
      onChange: () => onToolsChange(audienceOf(owner, source)),
      onChanged: () => countChange(source.id),
      onEvent: (event) => reportDeclared(source, event),
    });
  };

  const wantedConnections = () => {
    const wanted = sourcesOf(app.config).flatMap((source) =>
      ownersOf(app.config, source).map((owner) => ({ owner, source })),
    );
    return new Map(wanted.map(({ owner, source }) => [keyOf({ owner, id: source.id }), connect(owner, source)]));
  };

  const connectionFor = (owner: string, source: ServerSource) =>
    connections.get(keyOf({ owner: isShared(source) ? YOU : owner, id: source.id }));

  const connectedOf = (agent: AgentConfig | undefined) =>
    (agent ? sourcesFor(app.config, agent) : []).flatMap((source) => {
      const connection = connectionFor(agent!.id, source);
      return connection ? [{ source, connection }] : [];
    });

  const connectionOf = ({ owner, id }: ServerOwner): ServerConnection => {
    const source = requireSource(app.config, id);
    const agent = app.config.agents.get(owner);
    const isUsed = owner === YOU || (agent !== undefined && isUsedBy(agent, source));
    const connection = isUsed ? connectionFor(owner, source) : undefined;
    if (!connection) throw new UserError(`The ${source.kind} ${id} has no connection here`);
    return connection;
  };

  const remoteServer = (owner: ServerOwner): RemoteServer => {
    connectionOf(owner);
    const { server } = requireSource(app.config, owner.id);
    if (server.type === "local") throw new UserError(`${owner.id} is not a remote service`);
    return server;
  };

  const forget = (owner: ServerOwner) => {
    signIns.forget(owner);
    signInStore.remove(owner);
  };

  const removeUnusedImages = async () => {
    await Promise.all([...connections.values()].map(({ ready }) => ready));
    if (!app.closing()) await app.containers.mcpServers.removeUnusedImages((id) => app.config.plugins.has(id));
  };

  return {
    sync() {
      const previous = [...connections.values()];
      const next = wantedConnections();
      connections.clear();
      for (const [key, connection] of next) connections.set(key, connection);
      const kept = new Set(next.values());
      const closed = previous.filter((connection) => !kept.has(connection)).map((connection) => connection.close());
      void Promise.all(closed)
        .then(removeUnusedImages)
        .catch(() => undefined);
    },
    tools: (agentId, files) =>
      connectedOf(app.config.agents.get(agentId)).flatMap(({ source, connection }) =>
        agentTools(source, connection, files, agentId),
      ),
    toolLists: (agentId) =>
      Object.fromEntries(
        connectedOf(app.config.agents.get(agentId)).map(({ source: { id }, connection }) => [
          id,
          describeAgentTools(id, connection.tools()),
        ]),
      ),
    statuses: (agentId) =>
      connectedOf(app.config.agents.get(agentId)).map(({ source, connection }) => ({
        name: source.id,
        isShared: isShared(source),
        ...connection.status(),
      })),
    summary(pluginId) {
      const connection = connections.get(keyOf({ owner: YOU, id: pluginId }));
      return {
        connection: connection
          ? { isShared: isShared(requireSource(app.config, pluginId)), ...connection.status() }
          : null,
        changes: changes.get(pluginId) ?? 0,
      };
    },
    agentTools(pluginId) {
      const found = [YOU, ...app.config.agents.keys()].map((owner) => connections.get(keyOf({ owner, id: pluginId })));
      return describeAgentTools(
        pluginId,
        found.find((connection) => connection?.status().status === "connected")?.tools() ?? [],
      );
    },
    async callFromView(pluginId, tool, args, signal) {
      requirePlugin(app.config, pluginId);
      if (!isEnabled(app.config, pluginId)) throw new UserError(`The plugin ${pluginId} is turned off`);
      const connection = connectionOf({ owner: YOU, id: pluginId });
      await connection.ready;
      return callFromView(connection, tool, args, signal);
    },
    reconnect: (owner) => connectionOf(owner).reconnect(),
    startSignIn: (owner, origin) => signIns.start(owner, remoteServer(owner).url, origin),
    async finishSignIn(answer) {
      void connections.get(keyOf(await signIns.finish(answer)))?.reconnect();
    },
    async signOut(owner) {
      const connection = connectionOf(owner);
      forget(owner);
      await connection.reconnect();
    },
    forget(id) {
      const owners = new Set([YOU, ...app.config.agents.keys(), ...signInStore.ownersOf(id)]);
      for (const owner of owners) forget({ owner, id });
    },
    forgetAgent(agentId) {
      const servers = new Set([...sourcesOf(app.config).map(({ id }) => id), ...signInStore.serversOf(agentId)]);
      for (const id of servers) forget({ owner: agentId, id });
    },
    async deleteData(pluginId) {
      const remove = () => app.containers.mcpServers.removeData(pluginId);
      const connection = connections.get(keyOf({ owner: YOU, id: pluginId }));
      await (connection ? connection.reconnect(remove) : remove());
      countChange(pluginId);
    },
    ready: () => Promise.all([...connections.values()].map(({ ready }) => ready)),
    async close() {
      await Promise.all([...connections.values()].map((connection) => connection.close()));
    },
  };
}
