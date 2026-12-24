import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { errorText } from "../../shared/errorText.ts";
import type { LiveKind } from "../../shared/live.ts";
import type { LiveStream, StreamHandlers } from "../live/stream.ts";
import { type UserInput, userInput } from "../live/userInput.ts";
import { openEventStream } from "./eventStream.ts";

type LiveSession = {
  watch(handlers: StreamHandlers): Promise<LiveStream>;
  takeControl(): Promise<void>;
  returnControl(): Promise<void>;
  enter(inputs: UserInput[]): void;
};

const params = z.object({ id: z.string() });
const inputBody = z.object({ inputs: z.array(userInput).max(500) });

export const agentIdOf = (request: { params: unknown }) => params.parse(request.params).id;

export function registerLive(server: FastifyInstance, kind: LiveKind, sessionOf: (agentId: string) => LiveSession) {
  server.get(`/api/${kind}/:id/stream`, async (request, reply) => {
    const session = sessionOf(agentIdOf(request));
    reply.hijack();
    const { send, response } = openEventStream(reply.raw);
    let closed = false;
    response.on("close", () => {
      closed = true;
    });
    try {
      const stream = await session.watch({
        onFrame: (frame, shown) => send("frame", frame, shown),
        onUrl: (url, shown) => send("url", { url }, shown),
        onClose: () => response.end(),
      });
      if (closed) stream.close();
      response.on("close", stream.close);
    } catch (error) {
      send("failed", { message: errorText(error) });
      response.end();
    }
  });

  server.post(`/api/${kind}/:id/take`, async (request) => {
    await sessionOf(agentIdOf(request)).takeControl();
    return { ok: true };
  });

  server.post(`/api/${kind}/:id/return`, async (request) => {
    await sessionOf(agentIdOf(request)).returnControl();
    return { ok: true };
  });

  server.post(`/api/${kind}/:id/input`, async (request) => {
    sessionOf(agentIdOf(request)).enter(inputBody.parse(request.body).inputs);
    return { ok: true };
  });
}
