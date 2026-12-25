import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { App } from "../app.ts";
import { alwaysAllow } from "../permissions/alwaysAllow.ts";
import { answerApproval } from "../permissions/answer.ts";

const params = z.object({ id: z.coerce.number().int() });
const body = z.object({ allow: z.boolean() });

export function registerApprovals(server: FastifyInstance, app: App) {
  server.post("/api/approvals/:id", async (request) => {
    await answerApproval(app, params.parse(request.params).id, body.parse(request.body).allow);
    return { ok: true };
  });

  server.post("/api/approvals/:id/always", async (request) => {
    await alwaysAllow(app, params.parse(request.params).id);
    return { ok: true };
  });
}
