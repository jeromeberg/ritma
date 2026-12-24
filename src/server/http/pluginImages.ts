import { extname } from "node:path";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { PLUGIN_IMAGES } from "../../shared/plugins.ts";
import type { App } from "../app.ts";
import type { PluginConfig } from "../config/plugin.ts";
import { pluginIdOf } from "./plugins.ts";

const IMAGE_POLICY = "sandbox; default-src 'none'; frame-ancestors 'none'";
const IMAGE_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
};

const imageParams = z.object({ "*": z.string() });

function registerImages(
  server: FastifyInstance,
  base: string,
  find: (id: string) => PluginConfig | undefined | Promise<PluginConfig | undefined>,
) {
  server.route({
    method: "GET",
    url: `${base}/${PLUGIN_IMAGES}*`,
    onSend: async (_request, reply) => void reply.header("content-security-policy", IMAGE_POLICY),
    async handler(request, reply) {
      const path = PLUGIN_IMAGES + imageParams.parse(request.params)["*"];
      const plugin = await find(pluginIdOf(request));
      const type = IMAGE_TYPES[extname(path).toLowerCase()];
      if (!type || !plugin?.files.includes(path)) return reply.code(404).send({ error: "This picture does not exist" });
      return reply
        .header("cache-control", "private, no-cache")
        .type(type)
        .send(await plugin.folder.read(path));
    },
  });
}

export function registerPluginImages(server: FastifyInstance, app: App) {
  registerImages(server, "/api/plugins/:id", (id) => app.config.plugins.get(id));
  registerImages(server, "/api/plugin-drafts/:id", app.drafts.plugin);
  registerImages(server, "/api/bundled-plugins/:id", app.bundledPlugins.find);
}
