import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { App } from "../app.ts";
import { modelReference } from "../config/schema.ts";
import { changeRoutine, createRoutine, removeRoutine } from "../routines.ts";
import { runRoutineNow } from "../threads/routines.ts";
import { knownAgent } from "./knownAgent.ts";

const params = z.object({ routine: z.string() });
const fields = z.strictObject({
  title: z.string().trim().min(1, "Give the routine a title").max(100),
  task: z.string().trim().min(1, "Describe the task"),
  schedule: z.string().trim().min(1).nullable(),
  on: z.string().trim().min(1).nullable(),
  model: modelReference.nullable(),
  enabled: z.boolean(),
  report_to_chat: z.boolean(),
});

export function registerRoutines(server: FastifyInstance, app: App) {
  const target = (routeParams: unknown) => ({
    agentId: knownAgent(app, routeParams).id,
    routine: params.parse(routeParams).routine,
  });

  server.post("/api/agents/:id/routines", async (request) => {
    const { id } = knownAgent(app, request.params);
    return { id: await createRoutine(app, id, fields.parse(request.body)) };
  });

  server.patch("/api/agents/:id/routines/:routine", async (request) => {
    const { agentId, routine } = target(request.params);
    await changeRoutine(app, agentId, routine, fields.partial().parse(request.body));
    return { ok: true };
  });

  server.delete("/api/agents/:id/routines/:routine", async (request) => {
    const { agentId, routine } = target(request.params);
    await removeRoutine(app, agentId, routine);
    return { ok: true };
  });

  server.post("/api/agents/:id/routines/:routine/run", async (request) => {
    const { agentId, routine } = target(request.params);
    return { id: runRoutineNow(app, agentId, routine).id };
  });
}
