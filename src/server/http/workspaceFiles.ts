import type { Readable } from "node:stream";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { App } from "../app.ts";
import { UserError } from "../errors.ts";
import { workspaceFiles } from "../files/files.ts";
import { hasWorkspace, sandboxOf } from "../threads/lookup.ts";
import { knownAgent } from "./knownAgent.ts";

const MAX_PATH_LENGTH = 4_096;
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];
const FILE_POLICY = "default-src 'none'; sandbox";

const isJson = (text: string) => {
  try {
    return typeof JSON.parse(text) === "string";
  } catch {
    return false;
  }
};
const path = z
  .string()
  .max(MAX_PATH_LENGTH * 6)
  .refine(isJson, "Write the path as a JSON string")
  .transform((text): string => JSON.parse(text))
  .refine((text) => text.length <= MAX_PATH_LENGTH && !text.includes("\0"), "This path cannot be used");
const pathQuery = z.object({ path });
const listQuery = z.object({ path, limit: z.coerce.number().int().min(1).max(100_000) });
const saveQuery = z.object({ folder: path, name: path });
const replaceQuery = z.object({ path, base: z.hash("sha256") });
const size = z.coerce.number().int().min(0);

function attachmentHeader(filePath: string): string {
  const name = filePath.slice(filePath.lastIndexOf("/") + 1).toWellFormed();
  return `attachment; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (character) => `%${character.charCodeAt(0).toString(16)}`)}`;
}

export function registerWorkspaceFiles(server: FastifyInstance, app: App) {
  const filesOf = (params: unknown) => {
    const agent = knownAgent(app, params);
    if (!hasWorkspace(agent)) throw new UserError("This agent has no workspace");
    return workspaceFiles(app.containers, sandboxOf(app, agent));
  };

  server.get("/api/agents/:id/workspace", async (request) => {
    const { path: folder, limit } = listQuery.parse(request.query);
    return filesOf(request.params).list(folder, limit);
  });

  server.get("/api/agents/:id/workspace/preview", async (request) =>
    filesOf(request.params).preview(pathQuery.parse(request.query).path),
  );

  server.get("/api/agents/:id/workspace/file", async (request, reply) => {
    const { path: file } = pathQuery.parse(request.query);
    const gone = new AbortController();
    reply.raw.on("close", () => gone.abort());
    const { size: length, imageType, content } = await filesOf(request.params).open(file, gone.signal);
    return reply
      .type(imageType !== null && IMAGE_TYPES.includes(imageType) ? imageType : "application/octet-stream")
      .header("content-length", length)
      .header("content-disposition", attachmentHeader(file))
      .header("content-security-policy", FILE_POLICY)
      .header("cache-control", "no-store")
      .send(content);
  });

  server.delete("/api/agents/:id/workspace/file", async (request) => {
    await filesOf(request.params).remove(pathQuery.parse(request.query).path);
    return { ok: true };
  });

  server.register(async (uploads) => {
    uploads.addContentTypeParser("application/octet-stream", (_request, payload, done) => done(null, payload));
    uploads.post("/api/agents/:id/workspace/file", async (request) => {
      const { folder, name } = saveQuery.parse(request.query);
      return filesOf(request.params).save(
        folder,
        name,
        size.parse(request.headers["content-length"]),
        request.body as Readable,
      );
    });
    uploads.put("/api/agents/:id/workspace/file", async (request) => {
      const { path: file, base } = replaceQuery.parse(request.query);
      return filesOf(request.params).replace(
        file,
        base,
        size.parse(request.headers["content-length"]),
        request.body as Readable,
      );
    });
  });
}
