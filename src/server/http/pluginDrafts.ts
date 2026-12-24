import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { App } from "../app.ts";
import { pluginIdOf } from "./plugins.ts";

const installBody = z.object({ hash: z.string() });

export function registerPluginDrafts(server: FastifyInstance, app: App) {
  server.get("/api/plugin-drafts/:id", async (request) => app.drafts.describe(pluginIdOf(request)));

  server.post("/api/plugin-drafts/:id/install", async (request) => {
    await app.drafts.install(pluginIdOf(request), installBody.parse(request.body).hash);
    return { ok: true };
  });

  server.post("/api/plugin-drafts/:id/start", async (request) => ({
    tools: await app.drafts.start(pluginIdOf(request)),
  }));

  server.delete("/api/plugin-drafts/:id", async (request) => {
    await app.drafts.discard(pluginIdOf(request));
    return { ok: true };
  });
}
