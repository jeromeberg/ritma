import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { App } from "../app.ts";

const callback = z.object({ url: z.url() });

export function registerChatGPT(server: FastifyInstance, app: App) {
  const { signIn } = app.runtime;
  server.post("/api/chatgpt/start", async () => {
    signIn.start();
    return signIn.state();
  });
  server.post("/api/chatgpt/finish", async (request) => {
    signIn.finish(callback.parse(request.body).url);
    return signIn.state();
  });
  server.post("/api/chatgpt/sign-out", async () => {
    await signIn.signOut();
    return signIn.state();
  });
}
