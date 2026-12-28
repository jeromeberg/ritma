import type { FastifyInstance } from "fastify";
import type { App } from "../app.ts";
import { deleteAgent } from "../deleteAgent.ts";
import { createAgent, newAgentSchema } from "../newAgent.ts";
import { knownAgent } from "./knownAgent.ts";

export function registerAgents(server: FastifyInstance, app: App) {
  server.post("/api/agents", async (request) => createAgent(app, newAgentSchema.parse(request.body)));
  server.delete("/api/agents/:id", async ({ params }) => {
    await deleteAgent(app, knownAgent(app, params).id);
    return {};
  });
}
