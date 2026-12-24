import type { FastifyInstance } from "fastify";
import type { App } from "../app.ts";

export function registerProblems(server: FastifyInstance, app: App) {
  server.delete("/api/problems", async () => {
    app.clearErrors();
    return { ok: true };
  });
}
