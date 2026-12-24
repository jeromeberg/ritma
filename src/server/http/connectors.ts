import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import type { App } from "../app.ts";
import { connectorSettingsSchema } from "../config/connectors.ts";
import { serverIdentifier } from "../config/names.ts";
import { requireConnector } from "../mcp/sources.ts";

const params = z.object({ id: serverIdentifier });
const enabledBody = z.object({ enabled: z.boolean() });
const connectorIdOf = (request: FastifyRequest) => params.parse(request.params).id;

export function registerConnectors(server: FastifyInstance, app: App) {
  server.put("/api/connectors/:id", async (request) => {
    const id = connectorIdOf(request);
    const { settings } = z.object({ settings: connectorSettingsSchema(id) }).parse(request.body);
    await app.config.setConnector(id, settings);
    return { ok: true };
  });

  server.put("/api/connectors/:id/enabled", async (request) => {
    const id = connectorIdOf(request);
    requireConnector(app.config, id);
    await app.config.setServerEnabled("connector", id, enabledBody.parse(request.body).enabled);
    return { ok: true };
  });

  server.delete("/api/connectors/:id", async (request) => {
    const id = connectorIdOf(request);
    await app.config.removeServer("connector", id);
    app.servers.forget(id);
    return { ok: true };
  });
}
