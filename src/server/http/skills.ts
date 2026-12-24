import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { App } from "../app.ts";
import { skillFile } from "../config/load.ts";
import { agentIdentifier } from "../config/schema.ts";
import { UserError } from "../errors.ts";
import { knownAgent } from "./knownAgent.ts";
import { replacementFrom } from "./saveFile.ts";

const params = z.object({ skill: agentIdentifier });

export function registerSkills(server: FastifyInstance, app: App) {
  const target = (routeParams: unknown) => ({
    id: knownAgent(app, routeParams).id,
    file: skillFile(params.parse(routeParams).skill),
  });

  server.get("/api/agents/:id/skills/:skill", async (request) => {
    const { id, file } = target(request.params);
    const text = app.config.readFile(id, file);
    if (!text) throw new UserError("This skill does not exist");
    return { text };
  });

  server.put("/api/agents/:id/skills/:skill", async (request) => {
    const { id, file } = target(request.params);
    await app.config.editFile(id, file, replacementFrom(request.body), "user");
    return { ok: true };
  });

  server.delete("/api/agents/:id/skills/:skill", async (request) => {
    const { id, file } = target(request.params);
    await app.config.removeSkill(id, file, "user");
    return { ok: true };
  });
}
