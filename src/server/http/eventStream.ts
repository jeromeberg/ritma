import type { ServerResponse } from "node:http";

export type Send = (event: string, data: unknown, delivered?: () => void) => void;

export function openEventStream(response: ServerResponse): { response: ServerResponse; send: Send } {
  response.writeHead(200, {
    "content-type": "text/event-stream",
    "cache-control": "no-store",
    "x-accel-buffering": "no",
  });
  const send: Send = (event, data, delivered) => {
    if (!response.writableEnded)
      response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`, () => delivered?.());
  };
  return { response, send };
}
