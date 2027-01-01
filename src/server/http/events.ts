import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { App } from "../app.ts";
import { conversationOf } from "../threads/lookup.ts";
import { openEventStream, type Send } from "./eventStream.ts";
import { describeState } from "./state.ts";

const STATE_INTERVAL_MS = 100;
const HEARTBEAT_MS = 20_000;

const query = z.object({
  thread: z.preprocess((value) => (typeof value === "string" ? [value] : value), z.array(z.string()).default([])),
});

function createStateFeed(app: App) {
  const viewers = new Set<Send>();
  let latest = "";
  let timer: NodeJS.Timeout | undefined;

  const publish = () => {
    timer = undefined;
    if (app.closing() || viewers.size === 0) return;
    const state = describeState(app);
    const text = JSON.stringify(state);
    if (text === latest) return;
    latest = text;
    for (const send of viewers) send("state", state);
  };
  app.onChange(() => {
    if (viewers.size > 0) timer ??= setTimeout(publish, STATE_INTERVAL_MS);
  });

  return (send: Send): (() => void) => {
    const state = describeState(app);
    if (viewers.size === 0) latest = JSON.stringify(state);
    send("state", state);
    viewers.add(send);
    return () => void viewers.delete(send);
  };
}

function streamThread(app: App, threadId: string, send: Send): () => void {
  let stop: (() => void) | undefined;
  let closed = false;
  let watching = false;
  let hasReported = false;

  const watch = async (conversationId: number) => {
    const stopWatch = await app.runtime.watch(conversationId, (update) => send("thread", { threadId, ...update }));
    if (closed) stopWatch();
    else stop = stopWatch;
  };
  const retryLater = (error: unknown) => {
    watching = false;
    if (hasReported) return;
    hasReported = true;
    app.reportError(`Could not follow the thread: ${error}`);
  };
  const attach = () => {
    const conversationId = conversationOf(app, threadId);
    if (conversationId === null || watching || closed) return;
    watching = true;
    watch(conversationId).catch(retryLater);
  };
  const stopWaiting = app.onChange(attach);
  attach();

  return () => {
    closed = true;
    stopWaiting();
    stop?.();
  };
}

export function registerEvents(server: FastifyInstance, app: App) {
  const streamState = createStateFeed(app);
  server.get("/api/events", (request, reply) => {
    const { thread } = query.parse(request.query);
    reply.hijack();
    const { send } = openEventStream(reply.raw);
    const stops = [streamState(send), ...[...new Set(thread)].map((id) => streamThread(app, id, send))];
    const heartbeat = setInterval(() => reply.raw.write(": still here\n\n"), HEARTBEAT_MS);
    reply.raw.on("close", () => {
      clearInterval(heartbeat);
      for (const stop of stops) stop();
    });
  });
}
