import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyInstance } from "fastify";
import { z } from "zod";
import type { App } from "../app.ts";
import { UserError } from "../errors.ts";
import { registerAgents } from "./agents.ts";
import { registerApprovals } from "./approvals.ts";
import { registerBookmarks } from "./bookmarks.ts";
import { registerBrowser } from "./browser.ts";
import { registerChatGPT } from "./chatgpt.ts";
import { registerComputers } from "./computers.ts";
import { registerConnections } from "./connections.ts";
import { registerEvents } from "./events.ts";
import { registerAgentFiles } from "./agentFiles.ts";
import { registerGlobalFile } from "./globalFile.ts";
import { registerSession } from "./session.ts";
import { registerLive } from "./live.ts";
import { registerAgentServers } from "./agentServers.ts";
import { registerConnectors } from "./connectors.ts";
import { registerServerConnections } from "./serverConnections.ts";
import { registerPluginDrafts } from "./pluginDrafts.ts";
import { registerPlugins } from "./plugins.ts";
import { registerPluginImages } from "./pluginImages.ts";
import { registerPluginScreens } from "./pluginScreens.ts";
import { registerQuickChats } from "./quickChats.ts";
import { registerSearch } from "./search.ts";
import { registerSecrets } from "./secrets.ts";
import { registerProblems } from "./problems.ts";
import { registerRoutines } from "./routines.ts";
import { registerSkills } from "./skills.ts";
import { registerAgentSettings } from "./agentSettings.ts";
import { registerGeneralOptions } from "./generalOptions.ts";
import { registerThreads } from "./threads.ts";
import { registerTerminal } from "./terminal.ts";
import { registerWorkspaceFiles } from "./workspaceFiles.ts";

const CLIENT_DIRECTORY = fileURLToPath(new URL("../../../dist", import.meta.url));
const CONTENT_POLICY =
  "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

function refusalOf(error: unknown): { status: number; message: string } | undefined {
  if (!(error instanceof Error) || !("statusCode" in error)) return undefined;
  const status = Number(error.statusCode);
  return status >= 400 && status < 500 ? { status, message: error.message } : undefined;
}

function registerErrors(server: FastifyInstance, app: App) {
  server.setErrorHandler((error, _request, reply) => {
    if (error instanceof z.ZodError) return reply.code(400).send({ error: z.prettifyError(error) });
    if (error instanceof UserError) return reply.code(409).send({ error: error.message });
    const refusal = refusalOf(error);
    if (refusal) return reply.code(refusal.status).send({ error: refusal.message });
    app.reportError(String(error));
    return reply.code(500).send({ error: "Something failed on the server. See Problems." });
  });
}

function registerHeaders(server: FastifyInstance) {
  server.addHook("onSend", async (_request, reply) => {
    if (!reply.hasHeader("content-security-policy")) reply.header("content-security-policy", CONTENT_POLICY);
    reply.header("x-content-type-options", "nosniff");
    reply.header("referrer-policy", "no-referrer");
  });
}

export async function createServer(app: App): Promise<FastifyInstance> {
  const server = Fastify({ forceCloseConnections: true });
  registerErrors(server, app);
  registerHeaders(server);
  registerSession(server, app);
  registerThreads(server, app);
  registerQuickChats(server, app);
  registerApprovals(server, app);
  registerChatGPT(server, app);
  registerEvents(server, app);
  registerBrowser(server, app);
  registerLive(server, "desktop", app.desktops.of);
  registerAgents(server, app);
  registerAgentFiles(server, app);
  registerBookmarks(server, app);
  registerConnections(server, app);
  registerGlobalFile(server, app);
  registerPlugins(server, app);
  registerConnectors(server, app);
  registerAgentServers(server, app);
  registerServerConnections(server, app);
  registerPluginScreens(server, app);
  registerPluginImages(server, app);
  registerPluginDrafts(server, app);
  registerSearch(server, app);
  registerSecrets(server, app);
  registerProblems(server, app);
  registerRoutines(server, app);
  registerSkills(server, app);
  registerAgentSettings(server, app);
  registerGeneralOptions(server, app);
  registerWorkspaceFiles(server, app);
  registerComputers(server, app);
  registerTerminal(server, app);
  if (existsSync(CLIENT_DIRECTORY)) await server.register(fastifyStatic, { root: CLIENT_DIRECTORY });
  return server;
}
