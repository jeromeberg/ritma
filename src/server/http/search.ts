import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { MAX_SEARCH_LENGTH, MIN_SEARCH_LENGTH } from "../../shared/search.ts";
import type { App } from "../app.ts";
import { search } from "../search.ts";

const query = z.object({ text: z.string().trim().min(MIN_SEARCH_LENGTH).max(MAX_SEARCH_LENGTH) });

export function registerSearch(server: FastifyInstance, app: App) {
  server.get("/api/search", async (request) => search(app, query.parse(request.query).text));
}
