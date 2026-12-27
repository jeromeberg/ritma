import { once } from "node:events";
import { readFileSync } from "node:fs";
import { Readable } from "node:stream";
import { z } from "zod";
import type { FilePreview, Folder, SavedFile } from "../../shared/files.ts";
import type { AgentSandbox, Containers } from "../containers/open.ts";
import { UserError } from "../errors.ts";

type Action =
  | ["list", string, number]
  | ["preview", string]
  | ["read", string]
  | ["save", string, string, number]
  | ["replace", string, string, number]
  | ["remove", string]
  | ["collect", string, number, number];
type OpenedFile = { size: number; imageType: string | null; content: Readable };

const collected = z.object({ files: z.array(z.object({ path: z.string(), data: z.base64() })) });
const fileHeader = z.object({ size: z.number().int().min(0), imageType: z.string().nullable() });

const SCRIPT = readFileSync(new URL("./files.py", import.meta.url), "utf8");
const ROOT = "/workspace";
const TIMEOUT_SECONDS = 60;
const TRANSFER_TIMEOUT_SECONDS = 3_600;
const MAX_HEADER_BYTES = 1_000;

const commandFor = (action: Action) => ({
  directory: ROOT,
  argv: ["python3", "-I", "-c", SCRIPT, JSON.stringify(action)],
});

function parseAnswer<T>(text: string): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new UserError("The container gave no usable answer");
  }
}

function parseHeader(text: string): z.infer<typeof fileHeader> | undefined {
  try {
    return fileHeader.parse(JSON.parse(text));
  } catch {
    return undefined;
  }
}

async function readHeader(content: Readable): Promise<string | undefined> {
  let start = Buffer.alloc(0);
  while (start.length < MAX_HEADER_BYTES) {
    const chunk = content.read() as Buffer | null;
    if (chunk === null) {
      if (content.readableEnded) return undefined;
      await Promise.race([once(content, "readable"), once(content, "end")]);
      continue;
    }
    start = Buffer.concat([start, chunk]);
    const end = start.indexOf("\n");
    if (end === -1) continue;
    if (start.length > end + 1) content.unshift(start.subarray(end + 1));
    return start.subarray(0, end).toString("utf8");
  }
}

async function* exactly(source: Readable, size: number) {
  let missing = size;
  for await (const chunk of source as AsyncIterable<Buffer>) {
    if (missing > 0) yield chunk.subarray(0, missing);
    missing -= chunk.length;
    if (missing <= 0) return;
  }
  if (missing > 0) throw new Error("The file ended too early");
}

export function workspaceFiles(containers: Containers, sandbox: AgentSandbox) {
  const run = async <T>(action: Action, timeoutSeconds = TIMEOUT_SECONDS, input?: Readable): Promise<T> => {
    const { code, stdout, stderr } = await containers.run(sandbox, { ...commandFor(action), timeoutSeconds, input });
    if (code !== 0) throw new UserError(stderr.trim() || "The files could not be reached");
    return parseAnswer<T>(stdout);
  };
  return {
    list: (path: string, limit: number) => run<Folder>(["list", path, limit]),
    preview: (path: string) => run<FilePreview>(["preview", path]),
    async collect(path: string, maxFiles: number, maxBytes: number): Promise<Map<string, Buffer>> {
      const answer = collected.safeParse(await run(["collect", path, maxFiles, maxBytes]));
      if (!answer.success) throw new UserError("The container gave no usable answer");
      return new Map(answer.data.files.map((file) => [file.path, Buffer.from(file.data, "base64")]));
    },
    remove: (path: string) => run(["remove", path]),
    save: (folder: string, name: string, size: number, content: Readable) =>
      run<{ name: string }>(["save", folder, name, size], TRANSFER_TIMEOUT_SECONDS, content),
    replace: (path: string, base: string, size: number, content: Readable) =>
      run<SavedFile>(["replace", path, base, size], TRANSFER_TIMEOUT_SECONDS, content),
    async open(path: string, signal: AbortSignal): Promise<OpenedFile> {
      const child = await containers.open(sandbox, {
        ...commandFor(["read", path]),
        timeoutSeconds: TRANSFER_TIMEOUT_SECONDS,
        signal,
      });
      let problem = "";
      child.stdin.on("error", () => undefined).end();
      child.stderr
        .setEncoding("utf8")
        .on("data", (text: string) => void (problem = (problem + text).slice(0, MAX_HEADER_BYTES)));
      const closed = once(child, "close");
      closed.catch(() => undefined);
      const header = await readHeader(child.stdout);
      const answer = header === undefined ? undefined : parseHeader(header);
      if (answer) {
        const content = Readable.from(exactly(child.stdout, answer.size), { objectMode: false });
        return { ...answer, content: content.once("close", () => void child.kill()) };
      }
      child.kill();
      await closed;
      throw new UserError(problem.trim() || "The file could not be read");
    },
  };
}
