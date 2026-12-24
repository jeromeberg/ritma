import { once } from "node:events";
import { Worker } from "node:worker_threads";
import type { FetchedPage } from "./publicFetch.ts";

const PARSE_TIMEOUT_MS = 5_000;
const PARSE_MEMORY_MB = 256;
const PLAIN_TEXT = /^(text\/|application\/(json|xml|.*\+json|.*\+xml))/i;

async function parseInWorker(html: string, signal: AbortSignal): Promise<string> {
  const worker = new Worker(new URL("./readableWorker.ts", import.meta.url), {
    workerData: html,
    resourceLimits: { maxOldGenerationSizeMb: PARSE_MEMORY_MB },
  });
  try {
    const [text] = await once(worker, "message", {
      signal: AbortSignal.any([signal, AbortSignal.timeout(PARSE_TIMEOUT_MS)]),
    });
    return text;
  } catch (error) {
    signal.throwIfAborted();
    throw new Error("The page could not be turned into text", { cause: error });
  } finally {
    await worker.terminate();
  }
}

export async function readableText({ body, contentType }: FetchedPage, signal: AbortSignal): Promise<string> {
  if (/html/i.test(contentType)) return parseInWorker(body, signal);
  if (PLAIN_TEXT.test(contentType)) return body;
  throw new Error(`Cannot read content of type ${contentType || "unknown"}`);
}
