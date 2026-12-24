import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { TerminalOutput } from "../../shared/terminal.ts";
import type { App } from "../app.ts";
import { openEventStream } from "./eventStream.ts";
import { knownAgent } from "./knownAgent.ts";

const openBody = z.object({ folder: z.string().regex(/^(chat|threads\/[0-9a-f-]{36})$/) });
const inputBody = z.object({ data: z.string().max(200_000) });
const size = z.number().int().min(1).max(1_000);
const sizeBody = z.object({ columns: size, rows: size });

export function registerTerminal(server: FastifyInstance, app: App) {
  const sessionOf = (params: unknown) => app.terminals.of(knownAgent(app, params).id);
  const action = (method: "POST" | "DELETE", path: string, work: (params: unknown, body: unknown) => unknown) =>
    server.route({
      method,
      url: `/api/agents/:id/terminal${path}`,
      handler: async ({ params, body }) => {
        await work(params, body);
        return { ok: true };
      },
    });

  action("POST", "", (params, body) => sessionOf(params).open(`/workspace/${openBody.parse(body).folder}`));
  action("DELETE", "", (params) => sessionOf(params).end());
  action("POST", "/input", (params, body) => sessionOf(params).enter(inputBody.parse(body).data));
  action("POST", "/size", (params, body) => sessionOf(params).resize(sizeBody.parse(body)));

  server.get("/api/agents/:id/terminal/stream", async ({ params }, reply) => {
    const session = sessionOf(params);
    if (!session.isRunning()) return reply.code(409).send({ error: "The terminal is not open" });
    reply.hijack();
    const { send, response } = openEventStream(reply.raw);
    const leave = session.watch({
      onOutput: (output, isReplay, delivered) =>
        send("output", { data: output.toString("base64"), isReplay } satisfies TerminalOutput, delivered),
      onEnd: () => response.end(),
    });
    response.on("close", leave);
  });
}
