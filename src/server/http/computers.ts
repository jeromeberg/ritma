import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { App } from "../app.ts";
import { measureComputer } from "../computerDisk.ts";
import { knownAgent } from "./knownAgent.ts";

const snapshotParams = z.object({ snapshot: z.string().regex(/^\d+$/) });

export function registerComputers(server: FastifyInstance, app: App) {
  const { computers } = app.containers;
  const agentOf = (params: unknown) => knownAgent(app, params).id;
  const snapshotOf = (params: unknown) => snapshotParams.parse(params).snapshot;

  server.get("/api/agents/:id/computer", async ({ params }) => measureComputer(app, agentOf(params)));

  const action = (method: "POST" | "DELETE", path: string, work: (params: unknown) => Promise<void>) =>
    server.route({
      method,
      url: `/api/agents/:id/computer${path}`,
      handler: async ({ params }) => {
        await work(params);
        return measureComputer(app, agentOf(params));
      },
    });

  action("POST", "/restart", (params) => computers.restart(agentOf(params)));
  action("POST", "/reset", (params) => computers.reset(agentOf(params)));
  action("DELETE", "", (params) => computers.remove(agentOf(params)));
  action("POST", "/snapshots", (params) => computers.snapshot(agentOf(params)));
  action("POST", "/snapshots/:snapshot/restore", (params) => computers.restore(agentOf(params), snapshotOf(params)));
  action("DELETE", "/snapshots/:snapshot", (params) => computers.removeSnapshot(agentOf(params), snapshotOf(params)));
}
