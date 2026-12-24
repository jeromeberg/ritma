import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { App } from "../app.ts";
import { agentIdOf, registerLive } from "./live.ts";

const openBody = z.object({ url: z.url({ protocol: /^https?$/ }) });

export function registerBrowser(server: FastifyInstance, app: App) {
  registerLive(server, "browser", app.browsers.of);

  server.post("/api/browser/:id/open", async (request) => {
    await app.browsers.of(agentIdOf(request)).openAsUser(openBody.parse(request.body).url);
    return { ok: true };
  });
}
