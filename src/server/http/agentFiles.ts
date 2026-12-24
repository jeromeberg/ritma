import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { AgentFiles } from "../../shared/types.ts";
import type { App } from "../app.ts";
import { AGENT_FILES } from "../config/load.ts";
import { knownAgent } from "./knownAgent.ts";
import { replacementFrom } from "./saveFile.ts";

const fileParams = z.object({ file: z.enum(AGENT_FILES) });
const changeParams = z.object({ commit: z.string().regex(/^[0-9a-f]{40}$/) });

export function registerAgentFiles(server: FastifyInstance, app: App) {
  server.get("/api/agents/:id/files", async (request) => {
    const { id } = knownAgent(app, request.params);
    return Object.fromEntries(AGENT_FILES.map((file) => [file, app.config.readFile(id, file)])) as AgentFiles;
  });

  server.put("/api/agents/:id/files/:file", async (request) => {
    const { id } = knownAgent(app, request.params);
    const { file } = fileParams.parse(request.params);
    await app.config.editFile(id, file, replacementFrom(request.body), "user");
    return { ok: true };
  });

  server.get("/api/agents/:id/history", async (request) => app.config.history(knownAgent(app, request.params).id));

  server.get("/api/agents/:id/history/:commit", async (request) => {
    const { id } = knownAgent(app, request.params);
    const { commit } = changeParams.parse(request.params);
    return { difference: await app.config.difference(id, commit) };
  });

  server.post("/api/agents/:id/history/:commit/undo", async (request) => {
    const { id } = knownAgent(app, request.params);
    const { commit } = changeParams.parse(request.params);
    await app.config.undo(id, commit);
    return { ok: true };
  });
}
