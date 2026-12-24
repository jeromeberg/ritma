import type { ChildProcessWithoutNullStreams } from "node:child_process";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import { ReadBuffer, serializeMessage } from "@modelcontextprotocol/sdk/shared/stdio.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { JSONRPCMessage } from "@modelcontextprotocol/sdk/types.js";
import { createTrafficLimit, MAX_MESSAGE_BYTES } from "./trafficLimit.ts";

const MAX_WAITING_MESSAGES = 1_000;
const MAX_WAITING_BYTES = 32 * 1024 * 1024;
const CLOSE_STEP_MS = 2_000;
const KEPT_ERROR_CHARACTERS = 4_000;
const SHOWN_ERROR_LINES = 5;

export type StdioTransport = Transport & { errorOutput(): string };

const asError = (error: unknown) => (error instanceof Error ? error : new Error(String(error)));

async function endProcess(child: ChildProcessWithoutNullStreams) {
  const closed = once(child, "close").catch(() => undefined);
  child.stdin.end();
  for (const signal of ["SIGTERM", "SIGKILL"] as const) {
    if (await Promise.race([closed.then(() => true), sleep(CLOSE_STEP_MS, false, { ref: false })])) return;
    child.kill(signal);
  }
}

export function stdioTransport(launch: () => ChildProcessWithoutNullStreams): StdioTransport {
  const buffer = new ReadBuffer({ maxBufferSize: MAX_MESSAGE_BYTES });
  const traffic = createTrafficLimit();
  let child: ChildProcessWithoutNullStreams | undefined;
  let waiting = 0;
  let errors = "";
  let problem = "";

  const abandon = (error: unknown) => {
    problem = asError(error).message;
    const ended = child;
    child = undefined;
    ended?.kill("SIGKILL");
    transport.onerror?.(asError(error));
  };

  const readMessage = (): JSONRPCMessage | null | undefined => {
    try {
      return buffer.readMessage();
    } catch (error) {
      transport.onerror?.(asError(error));
      return undefined;
    }
  };

  const deliver = () => {
    for (let message = readMessage(); message !== null && child; message = readMessage()) {
      traffic.count(1, 0);
      if (message) transport.onmessage?.(message);
    }
  };

  const guarded = (read: (chunk: Buffer) => void) => (chunk: Buffer) => {
    if (!child) return;
    try {
      traffic.count(0, chunk.length);
      read(chunk);
    } catch (error) {
      abandon(error);
    }
  };

  const readOutput = (chunk: Buffer) => {
    buffer.append(chunk);
    deliver();
  };
  const readErrors = (chunk: Buffer) => {
    errors = (errors + chunk.toString("utf8")).slice(-KEPT_ERROR_CHARACTERS);
  };

  const listen = (started: ChildProcessWithoutNullStreams) => {
    started.stdout.on("data", guarded(readOutput));
    started.stderr.on("data", guarded(readErrors));
    started.stdin.on("error", () => undefined);
    started.on("error", (error) => transport.onerror?.(error));
    started.on("close", () => {
      child = undefined;
      transport.onclose?.();
    });
  };

  const transport: StdioTransport = {
    async start() {
      child = launch();
      listen(child);
      await once(child, "spawn");
    },
    async send(message) {
      const target = child;
      if (!target) throw new Error("Not connected");
      if (waiting >= MAX_WAITING_MESSAGES || target.stdin.writableLength > MAX_WAITING_BYTES) {
        abandon(new Error("The server does not read what it is sent, so it was disconnected"));
        throw new Error(problem);
      }
      waiting += 1;
      await new Promise<void>((resolve, reject) =>
        target.stdin.write(serializeMessage(message), (error) => (error ? reject(error) : resolve())),
      ).finally(() => (waiting -= 1));
    },
    async close() {
      const ended = child;
      child = undefined;
      if (ended) await endProcess(ended);
    },
    errorOutput: () =>
      [errors.trim().split("\n").slice(-SHOWN_ERROR_LINES).join("\n"), problem].filter(Boolean).join("\n"),
  };
  return transport;
}
