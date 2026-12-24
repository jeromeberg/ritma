import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { APP_NAME } from "../../shared/app.ts";
import { YOU } from "../../shared/mcpServers.ts";
import type { App } from "../app.ts";
import { serverIdentifier } from "../config/names.ts";
import { UserError } from "../errors.ts";
import { CALLBACK_PATH } from "../mcp/signIns.ts";
import type { ServerOwner } from "../mcp/signInStore.ts";
import { knownAgent } from "./knownAgent.ts";
import { pluginIdOf } from "./plugins.ts";

const agentParams = z.object({ server: serverIdentifier });
const callbackQuery = z.object({
  state: z.string().min(1),
  code: z.string().min(1).optional(),
  iss: z.string().optional(),
});

function describeSignInError(error: unknown): string {
  return error instanceof Error ? error.message.slice(0, 300) : "unknown reason";
}

const page = (message: string) =>
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${APP_NAME}</title><body style="font:16px/1.5 system-ui;max-width:32rem;margin:20vh auto;padding:0 1rem"><p>${message}</p><p><a href="/">Return to ${APP_NAME}</a></p></body></html>`;

type OwnerOf = (request: FastifyRequest) => ServerOwner;

function registerReconnect(server: FastifyInstance, app: App, base: string, ownerOf: OwnerOf) {
  server.post(`${base}/reconnect`, async (request) => {
    await app.servers.reconnect(ownerOf(request));
    return { ok: true };
  });
}

function registerSignIn(server: FastifyInstance, app: App, base: string, ownerOf: OwnerOf) {
  server.post(`${base}/sign-in`, async (request) => {
    const { origin } = new URL(request.headers.origin!);
    const url = await app.servers.startSignIn(ownerOf(request), origin).catch((error) => {
      throw new UserError(`The sign-in could not start: ${describeSignInError(error)}`);
    });
    return { url };
  });

  server.post(`${base}/sign-out`, async (request) => {
    await app.servers.signOut(ownerOf(request));
    return { ok: true };
  });
}

function registerCallback(server: FastifyInstance, app: App) {
  server.get(CALLBACK_PATH, { exposeHeadRoute: false }, async (request, reply) => {
    reply.type("text/html").header("cache-control", "no-store");
    try {
      await app.servers.finishSignIn(callbackQuery.parse(request.query));
      return page("You are signed in. Close this page or return to the app.");
    } catch {
      reply.code(400);
      return page("The sign-in did not finish. Return to the app and start it again.");
    }
  });
}

export function registerServerConnections(server: FastifyInstance, app: App) {
  const agentsServer: OwnerOf = (request) => ({
    owner: knownAgent(app, request.params).id,
    id: agentParams.parse(request.params).server,
  });
  registerReconnect(server, app, "/api/plugins/:id", (request) => ({ owner: YOU, id: pluginIdOf(request) }));
  registerReconnect(server, app, "/api/agents/:id/plugins/:server", agentsServer);
  registerReconnect(server, app, "/api/agents/:id/connectors/:server", agentsServer);
  registerSignIn(server, app, "/api/agents/:id/connectors/:server", agentsServer);
  registerCallback(server, app);
}
