import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import type { PluginDetails } from "../../shared/plugins.ts";
import type { App } from "../app.ts";
import { serverIdentifier } from "../config/names.ts";
import { UserError } from "../errors.ts";
import { readmeOf } from "../plugins/readme.ts";
import { requirePlugin } from "../plugins/usage.ts";

const params = z.object({ id: serverIdentifier });
const enabledBody = z.object({ enabled: z.boolean() });

export const pluginIdOf = (request: Pick<FastifyRequest, "params">) => params.parse(request.params).id;

export function registerPlugins(server: FastifyInstance, app: App) {
  server.get("/api/plugins/:id", async (request): Promise<PluginDetails> => {
    const plugin = requirePlugin(app.config, pluginIdOf(request));
    return { files: plugin.files, tools: app.servers.agentTools(plugin.id), readme: await readmeOf(plugin) };
  });

  server.put("/api/plugins/:id/enabled", async (request) => {
    const { id } = requirePlugin(app.config, pluginIdOf(request));
    await app.config.setServerEnabled("plugin", id, enabledBody.parse(request.body).enabled);
    return { ok: true };
  });

  server.delete("/api/plugins/:id", async (request) => {
    const id = pluginIdOf(request);
    await app.config.removeServer("plugin", id);
    return { ok: true };
  });

  server.delete("/api/plugins/:id/data", async (request) => {
    await app.servers.deleteData(pluginIdOf(request));
    return { ok: true };
  });

  server.get("/api/bundled-plugins", async () => app.bundledPlugins.list());

  server.get("/api/bundled-plugins/:id", async (request): Promise<PluginDetails> => {
    const plugin = await app.bundledPlugins.find(pluginIdOf(request));
    if (!plugin) throw new UserError("This plugin does not come with the app");
    return { files: plugin.files, tools: [], readme: await readmeOf(plugin) };
  });

  server.post("/api/bundled-plugins/:id", async (request) => {
    await app.bundledPlugins.install(pluginIdOf(request));
    return { ok: true };
  });
}
