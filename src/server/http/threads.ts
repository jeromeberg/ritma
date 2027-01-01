import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { THINKING_LEVELS } from "../../shared/agents.ts";
import { ATTACHMENT_LIMIT_TEXT, MAX_ATTACHMENT_BYTES, MAX_ATTACHMENTS } from "../../shared/attachments.ts";
import { MAX_PAGE_TEXT } from "../../shared/plugins.ts";
import type { Inspection } from "../../shared/types.ts";
import type { App } from "../app.ts";
import { clearChat } from "../threads/clear.ts";
import { cancelThread, continueThread, sendMessage, stopChat } from "../threads/control.ts";
import { createThread } from "../threads/create.ts";
import { conversationOf, requireThread } from "../threads/lookup.ts";
import { describeOpenPage } from "../threads/openPage.ts";
import { rescheduleThread } from "../threads/postpone.ts";
import { setThinking } from "../threads/thinking.ts";
import { describeThread } from "./state.ts";

const threadParams = z.object({ id: z.string() });
const when = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("now") }),
  z.object({ kind: z.literal("tonight") }),
  z.object({ kind: z.literal("at"), time: z.number().int() }),
  z.object({ kind: z.literal("unscheduled") }),
]);
const thinkingBody = z.object({ level: z.enum(THINKING_LEVELS) });
const scheduleBody = z.object({ when });
const openPage = z.object({ plugin: z.string(), text: z.string().trim().min(1).max(MAX_PAGE_TEXT) });
const threadBody = z.object({
  page: openPage.optional(),
  when: when.default({ kind: "now" }),
  agentId: z.string(),
  title: z.string().trim().max(100).default(""),
  task: z.string().trim().min(1),
  model: z.string().trim().nullable().default(null),
});
const attachment = z.object({
  name: z.string().min(1).max(500),
  type: z.string().max(200),
  data: z
    .base64()
    .transform((data) => Buffer.from(data, "base64"))
    .refine(({ length }) => length <= MAX_ATTACHMENT_BYTES, `A file can have at most ${ATTACHMENT_LIMIT_TEXT}`),
});
export const messageBody = z
  .object({
    page: openPage.optional(),
    text: z.string().trim(),
    files: z.array(attachment).max(MAX_ATTACHMENTS, `Attach at most ${MAX_ATTACHMENTS} files`).default([]),
  })
  .refine(({ text, files }) => text !== "" || files.length > 0, "Write a message or attach a file");
const imageParams = z.object({
  id: z.string(),
  messageId: z.coerce.number().int(),
  index: z.coerce.number().int().min(0),
});
export const MESSAGE_BODY_LIMIT = Math.ceil(MAX_ATTACHMENTS * MAX_ATTACHMENT_BYTES * (4 / 3)) + 1024 * 1024;
const pageQuery = z.object({ before: z.coerce.number().int().optional() });

async function inspectThread(app: App, id: string): Promise<Inspection> {
  const thread = requireThread(app, id);
  const sent =
    thread.conversationId === null ? { systemPrompt: "", tools: [] } : await app.runtime.inspect(thread.conversationId);
  const usage = app.store.usage.byModel(id).map(({ estimate: _estimate, ...row }) => row);
  return { ...sent, events: app.store.events.ofThread(id), usage };
}

export function registerThreads(server: FastifyInstance, app: App) {
  const actions = { cancel: cancelThread, continue: continueThread, stop: stopChat, clear: clearChat };

  server.post("/api/threads", async (request) => {
    const { page, ...body } = threadBody.parse(request.body);
    const { id } = createThread(app, { ...body, createdByThread: null, pageNote: page && describeOpenPage(app, page) });
    return { id };
  });

  server.get("/api/threads/:id", async (request) => describeThread(app, threadParams.parse(request.params).id));

  server.post("/api/threads/:id/messages", { bodyLimit: MESSAGE_BODY_LIMIT }, async (request) => {
    const { text, files, page } = messageBody.parse(request.body);
    await sendMessage(app, threadParams.parse(request.params).id, text, files, page && describeOpenPage(app, page));
    return { ok: true };
  });

  server.get("/api/threads/:id/messages/:messageId/images/:index", async (request, reply) => {
    const { id, messageId, index } = imageParams.parse(request.params);
    const conversationId = conversationOf(app, id);
    const image = conversationId === null ? undefined : await app.runtime.userImage(conversationId, messageId, index);
    if (!image) return reply.code(404).send({ error: "This image does not exist" });
    return reply
      .type(image.mimeType)
      .header("cache-control", "private, max-age=31536000, immutable")
      .send(Buffer.from(image.data, "base64"));
  });

  server.get("/api/threads/:id/messages", async (request) => {
    const conversationId = conversationOf(app, threadParams.parse(request.params).id);
    if (conversationId === null) return { messages: [], hasEarlier: false };
    return app.runtime.messagesBefore(conversationId, pageQuery.parse(request.query).before);
  });

  server.get("/api/threads/:id/inspection", async (request) =>
    inspectThread(app, threadParams.parse(request.params).id),
  );

  server.post("/api/threads/:id/thinking", async (request) => {
    await setThinking(app, threadParams.parse(request.params).id, thinkingBody.parse(request.body).level);
    return { ok: true };
  });

  server.post("/api/threads/:id/schedule", async (request) => {
    await rescheduleThread(app, threadParams.parse(request.params).id, scheduleBody.parse(request.body).when);
    return { ok: true };
  });

  for (const [name, action] of Object.entries(actions)) {
    server.post(`/api/threads/:id/${name}`, async (request) => {
      await action(app, threadParams.parse(request.params).id);
      return { ok: true };
    });
  }
}
