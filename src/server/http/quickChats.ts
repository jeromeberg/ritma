import type { FastifyInstance } from "fastify";
import type { App } from "../app.ts";
import { startQuickChat } from "../threads/startQuickChat.ts";
import { MESSAGE_BODY_LIMIT, messageBody } from "./threads.ts";

export function registerQuickChats(server: FastifyInstance, app: App) {
  server.post("/api/quick-chats", { bodyLimit: MESSAGE_BODY_LIMIT }, async (request) => {
    const { text, files } = messageBody.parse(request.body);
    return { id: await startQuickChat(app, text, files) };
  });
}
