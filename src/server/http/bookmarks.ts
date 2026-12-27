import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { App } from "../app.ts";
import { addBookmark, bookmarkedMessages } from "../bookmarks.ts";

const body = z.object({ threadId: z.string(), messageId: z.number().int() });
const params = z.object({ id: z.coerce.number().int() });

export function registerBookmarks(server: FastifyInstance, app: App) {
  server.get("/api/bookmarks/messages", async () => bookmarkedMessages(app));

  server.post("/api/bookmarks", async (request) => {
    const { threadId, messageId } = body.parse(request.body);
    await addBookmark(app, threadId, messageId);
    return { ok: true };
  });

  server.delete("/api/bookmarks/:id", async (request) => {
    app.store.bookmarks.remove(params.parse(request.params).id);
    app.changed();
    return { ok: true };
  });
}
