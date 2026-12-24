import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { ToolLists } from "../../shared/mcpServers.ts";
import type { App } from "../app.ts";
import { serverIdentifier } from "../config/names.ts";
import { requireConnector } from "../mcp/sources.ts";
import { requirePlugin } from "../plugins/usage.ts";
import { knownAgent } from "./knownAgent.ts";

const params = z.object({ server: serverIdentifier });
const enabledBody = z.object({ enabled: z.boolean() });
const KINDS = [
  { kind: "plugin", path: "plugins", require: requirePlugin },
  { kind: "connector", path: "connectors", require: requireConnector },
] as const;

export function registerAgentServers(server: FastifyInstance, app: App) {
  server.get("/api/agents/:id/server-tools", async (request): Promise<ToolLists> =>
    app.servers.toolLists(knownAgent(app, request.params).id),
  );

  for (const { kind, path, require } of KINDS) {
    server.put(`/api/agents/:id/${path}/:server/enabled`, async (request) => {
      const { id } = knownAgent(app, request.params);
      const { server: serverId } = params.parse(request.params);
      const { enabled } = enabledBody.parse(request.body);
      if (enabled) require(app.config, serverId);
      await app.config.setAgentServer(id, kind, serverId, enabled);
      return { ok: true };
    });
  }
}
