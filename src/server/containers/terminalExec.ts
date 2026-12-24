import { once } from "node:events";
import { type IncomingMessage, request } from "node:http";
import { Duplex } from "node:stream";
import { json } from "node:stream/consumers";
import { dockerStream } from "./docker.ts";

export type TerminalSize = { columns: number; rows: number };
export type TerminalExec = { stream: Duplex; resize(size: TerminalSize): Promise<void>; close(): void };
type Exec = { container: string; user: string; command: string[]; environment: string[] };

function callEngine(path: string, body: object, headers: Record<string, string> = {}) {
  const relay = dockerStream(["system", "dial-stdio"]);
  relay.stderr.resume();
  const connection = Duplex.from({ readable: relay.stdout, writable: relay.stdin });
  connection.on("error", () => undefined);
  const payload = JSON.stringify(body);
  const call = request({
    method: "POST",
    path,
    createConnection: () => connection,
    headers: {
      host: "docker",
      "content-type": "application/json",
      "content-length": Buffer.byteLength(payload),
      ...headers,
    },
  });
  const ignoreLateErrors = () => undefined;
  call.on("error", ignoreLateErrors);
  relay.on("error", (error) => call.destroy(error));
  call.end(payload);
  return { call, close: () => void relay.kill() };
}

async function ask(path: string, body: object = {}): Promise<unknown> {
  const { call, close } = callEngine(path, body);
  try {
    const [response] = (await once(call, "response")) as [IncomingMessage];
    if (response.statusCode! >= 300) throw new Error(`Docker refused the terminal (${response.statusCode})`);
    return response.statusCode === 201 ? await json(response) : undefined;
  } finally {
    close();
  }
}

async function attach(id: string): Promise<{ stream: Duplex; close: () => void }> {
  const { call, close } = callEngine(
    `/exec/${id}/start`,
    { Detach: false, Tty: true },
    { connection: "Upgrade", upgrade: "tcp" },
  );
  return new Promise((resolve, reject) => {
    const fail = (error: Error) => {
      close();
      reject(error);
    };
    call.on("error", fail);
    call.on("response", ({ statusCode }) => fail(new Error(`Docker refused the terminal (${statusCode})`)));
    call.on("upgrade", (_response, stream, head) => {
      if (head.length > 0) stream.unshift(head);
      resolve({ stream, close });
    });
  });
}

export async function openTerminalExec({ container, user, command, environment }: Exec): Promise<TerminalExec> {
  const created = await ask(`/containers/${encodeURIComponent(container)}/exec`, {
    AttachStdin: true,
    AttachStdout: true,
    AttachStderr: true,
    Tty: true,
    User: user,
    Cmd: command,
    Env: environment,
  });
  const { Id: id } = created as { Id: string };
  const { stream, close } = await attach(id);
  return {
    stream,
    close,
    resize: async ({ columns, rows }) => void (await ask(`/exec/${id}/resize?w=${columns}&h=${rows}`)),
  };
}
