import type { FastifyInstance } from "fastify";
import type { App } from "../app.ts";
import { replacementFrom } from "./saveFile.ts";

export function registerGlobalFile(server: FastifyInstance, app: App) {
  server.get("/api/config", async () => ({ text: app.config.readGlobalFile() }));

  server.put("/api/config", async (request) => {
    await app.config.editGlobalFile(replacementFrom(request.body));
    return { ok: true };
  });
}
