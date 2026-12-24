import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { PLUGIN_VIEW, type ViewToolResult } from "../../shared/plugins.ts";
import type { App } from "../app.ts";
import type { PluginConfig } from "../config/plugin.ts";
import { isEnabled } from "../plugins/usage.ts";
import { pluginIdOf } from "./plugins.ts";

const VIEW_POLICY =
  "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; " +
  "media-src data: blob:; connect-src 'none'; webrtc 'block'; frame-ancestors 'self'";
const CALL_BODY_LIMIT = 20 * 1024 * 1024;

const toolParams = z.object({ tool: z.string().min(1).max(200) });
const callBody = z.object({ arguments: z.record(z.string(), z.json()).default({}) });

type Screens = {
  plugin(id: string): PluginConfig | undefined;
  call(id: string, tool: string, args: Record<string, unknown>, signal: AbortSignal): Promise<ViewToolResult>;
};

function registerScreens(server: FastifyInstance, base: string, { plugin: find, call }: Screens) {
  server.route({
    method: "GET",
    url: `${base}/view`,
    onSend: async (_request, reply) => {
      reply
        .header("content-security-policy", VIEW_POLICY)
        .header("connection-allowlist", "()")
        .header("x-dns-prefetch-control", "off");
    },
    async handler(request, reply) {
      const plugin = find(pluginIdOf(request));
      if (!plugin) return reply.code(404).send({ error: "This plugin is not installed or is turned off" });
      const tag = `"${plugin.viewHash}"`;
      reply.header("etag", tag).header("cache-control", "private, no-cache");
      if (request.headers["if-none-match"] === tag) return reply.code(304).send();
      return reply.type("text/html; charset=utf-8").send(await plugin.folder.read(PLUGIN_VIEW));
    },
  });

  server.post(`${base}/tools/:tool`, { bodyLimit: CALL_BODY_LIMIT }, async (request, reply) => {
    const gone = new AbortController();
    reply.raw.on("close", () => gone.abort());
    return call(
      pluginIdOf(request),
      toolParams.parse(request.params).tool,
      callBody.parse(request.body ?? {}).arguments,
      gone.signal,
    );
  });
}

export function registerPluginScreens(server: FastifyInstance, app: App) {
  registerScreens(server, "/api/plugins/:id", {
    plugin: (id) => (isEnabled(app.config, id) ? app.config.plugins.get(id) : undefined),
    call: app.servers.callFromView,
  });
  registerScreens(server, "/api/plugin-drafts/:id", { plugin: app.drafts.plugin, call: app.drafts.callFromView });
}
