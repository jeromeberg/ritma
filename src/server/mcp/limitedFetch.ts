import type { FetchLike } from "@modelcontextprotocol/sdk/shared/transport.js";
import { MAX_MESSAGE_BYTES, type TrafficLimit } from "./trafficLimit.ts";

const LINE_END = 10;
const CARRIAGE_RETURN = 13;
const TOO_LARGE = `The service sent more than ${MAX_MESSAGE_BYTES / 1024 / 1024} MB in one answer`;

type SizeCheck = (chunk: Uint8Array) => void;

function wholeAnswerCheck(): SizeCheck {
  let size = 0;
  return (chunk) => {
    size += chunk.length;
    if (size > MAX_MESSAGE_BYTES) throw new Error(TOO_LARGE);
  };
}

function eventCheck(): SizeCheck {
  let eventSize = 0;
  let isLineEmpty = true;
  return (chunk) => {
    for (const byte of chunk) {
      eventSize += 1;
      if (byte === LINE_END && isLineEmpty) eventSize = 0;
      if (byte !== CARRIAGE_RETURN) isLineEmpty = byte === LINE_END;
    }
    if (eventSize > MAX_MESSAGE_BYTES) throw new Error(TOO_LARGE);
  };
}

const isEventStream = ({ headers }: Response) => headers.get("content-type")?.includes("text/event-stream") === true;

function limitAnswer(response: Response, traffic: TrafficLimit, onExceeded: (error: Error) => void): Response {
  if (!response.body) return response;
  const check = isEventStream(response) ? eventCheck() : wholeAnswerCheck();
  const limited = response.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        try {
          traffic.count(0, chunk.length);
          check(chunk);
          controller.enqueue(chunk);
        } catch (error) {
          onExceeded(error as Error);
          controller.error(error);
        }
      },
    }),
  );
  const { status, statusText, headers, url, redirected } = response;
  return Object.defineProperties(new Response(limited, { status, statusText, headers }), {
    url: { value: url },
    redirected: { value: redirected },
  });
}

export const limitedFetch =
  (base: FetchLike, traffic: TrafficLimit, onExceeded: (error: Error) => void = () => undefined): FetchLike =>
  async (url, init) =>
    limitAnswer(await base(url, init), traffic, onExceeded);
