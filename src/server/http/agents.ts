import type { FastifyInstance } from "fastify";
import type { App } from "../app.ts";
import { createAgent, newAgentSchema } from "../newAgent.ts";

export function registerAgents(server: FastifyInstance, app: App) {
  server.post("/api/agents", async (request) => createAgent(app, newAgentSchema.parse(request.body)));
}
