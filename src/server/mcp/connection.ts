import { createHash } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { CallToolResult, Tool } from "@modelcontextprotocol/sdk/types.js";
import { APP_NAME } from "../../shared/app.ts";
import type { ServerStatus } from "../../shared/types.ts";
import { describeFailure, isSessionLost, isUnauthorized } from "./failure.ts";
import { type PluginEvent, pluginEventNotification } from "./pluginEvents.ts";
import type { ServerSource } from "./sources.ts";
import { isReadOnly, listAllTools } from "./toolList.ts";
import { hasAuthorization, openTransport, secretNamesOf, type ServerHost } from "./transport.ts";

const FIRST_RETRY_MS = 5_000;
const LONGEST_RETRY_MS = 10 * 60 * 1000;
const CALL_TIMEOUT_MS = 10 * 60 * 1000;

type ConnectionStatus = Pick<ServerStatus, "status" | "detail">;
type Listeners = { onChange(): void; onChanged(): void; onEvent(event: PluginEvent): void };

export type CallMeta = { "ritma/agent": string };

export type ServerConnection = {
  readonly key: string;
  status(): ConnectionStatus & { toolCount: number };
  tools(): Tool[];
  call(tool: string, args: Record<string, unknown>, signal: AbortSignal, meta?: CallMeta): Promise<CallToolResult>;
  readonly ready: Promise<void>;
  reconnect(whileStopped?: () => Promise<void>): Promise<void>;
  close(): Promise<void>;
};

export class CallFailure extends Error {
  readonly summary: string;
  readonly detail: string;

  constructor(summary: string, detail: string) {
    super([summary, detail].filter(Boolean).join("\n"));
    this.summary = summary;
    this.detail = detail;
  }
}

export function connectionKey({ server, plugin }: ServerSource, secrets: ServerHost["secrets"]): string {
  const values = secretNamesOf(server).map((name) => secrets.get(name) ?? null);
  return createHash("sha256")
    .update(JSON.stringify([server, plugin?.manifest.data, plugin?.codeHash, values]))
    .digest("hex");
}

export function connectServer(
  source: ServerSource,
  host: ServerHost,
  { onChange, onChanged, onEvent }: Listeners,
): ServerConnection {
  const { kind, id, server } = source;
  let client: Client | undefined;
  let stopLatest = async () => {};
  let listed: Tool[] = [];
  let status: ConnectionStatus = { status: "connecting", detail: "" };
  let closed = false;
  let attempt = 0;
  let retryDelay = FIRST_RETRY_MS;
  let retry: NodeJS.Timeout | undefined;

  const update = (next: ConnectionStatus) => {
    status = next;
    onChange();
  };

  const hiddenValues = () => [
    ...secretNamesOf(server).flatMap((variable) => host.secrets.get(variable) ?? []),
    ...host.signIns.secretsOf({ owner: host.owner, id }),
  ];
  const explain = (error: unknown, errorOutput = "") => describeFailure(error, errorOutput, hiddenValues());

  const scheduleRetry = () => {
    clearTimeout(retry);
    retry = setTimeout(() => void connect(), retryDelay).unref();
    retryDelay = Math.min(retryDelay * 2, LONGEST_RETRY_MS);
  };

  const fail = (error: unknown, errorOutput: string) => {
    client = undefined;
    listed = [];
    if (server.type !== "local" && !hasAuthorization(server) && isUnauthorized(error)) {
      return update({ status: "needs_sign_in", detail: "Sign in to use this connector" });
    }
    update({ status: "failed", detail: explain(error, errorOutput) });
    scheduleRetry();
  };

  const refreshTools = async (source: Client) => {
    const tools = await listAllTools(id, source);
    if (source !== client) return;
    listed = tools;
    onChange();
  };

  const createClient = (): Client => {
    const next = new Client(
      { name: APP_NAME, version: "1.0.0" },
      {
        listChanged: { tools: { autoRefresh: false, onChanged: () => void refreshTools(next).catch(() => undefined) } },
      },
    );
    return next;
  };

  const end = async (ended: Client, stop: () => Promise<void>) => {
    await ended.close().catch(() => undefined);
    await stop().catch(() => undefined);
  };

  async function connect(): Promise<void> {
    if (closed) return;
    const current = ++attempt;
    const isCurrent = () => !closed && current === attempt;
    const next = createClient();
    const isReady = Promise.withResolvers<void>();
    next.setNotificationHandler(pluginEventNotification, async ({ params }) => {
      await isReady.promise;
      if (isCurrent()) onEvent(params);
    });
    let opened: Awaited<ReturnType<typeof openTransport>> | undefined;
    stopLatest = async () => end(next, async () => opened?.stop());
    try {
      opened = await openTransport(source, host);
      if (!isCurrent()) return void (await end(next, opened.stop));
      const { errorOutput, stop } = opened;
      await next.connect(opened.transport);
      const tools = await listAllTools(id, next);
      if (!isCurrent()) return void (await end(next, stop));
      next.onclose = () => {
        if (!isCurrent()) return;
        void stop().catch(() => undefined);
        fail(new Error("The server closed the connection"), errorOutput());
      };
      client = next;
      listed = tools;
      retryDelay = FIRST_RETRY_MS;
      update({ status: "connected", detail: "" });
      isReady.resolve();
    } catch (error) {
      await end(next, async () => opened?.stop());
      if (isCurrent()) fail(error, opened?.errorOutput() ?? "");
    }
  }

  const disconnect = async () => {
    attempt += 1;
    clearTimeout(retry);
    client = undefined;
    listed = [];
    await stopLatest();
  };

  const reconnect = async (whileStopped?: () => Promise<void>) => {
    await disconnect();
    retryDelay = FIRST_RETRY_MS;
    update({ status: "connecting", detail: "" });
    try {
      await whileStopped?.();
    } finally {
      await connect();
    }
  };

  const recoverFrom = async (error: unknown) => {
    if (isSessionLost(error)) return reconnect();
    if (!isUnauthorized(error)) return;
    void disconnect();
    fail(error, "");
  };

  const call = async (
    name: string,
    args: Record<string, unknown>,
    signal: AbortSignal,
    meta?: CallMeta,
  ): Promise<CallToolResult> => {
    const active = client;
    const tool = listed.find((each) => each.name === name);
    if (!active) throw new CallFailure(`The ${kind} ${id} is not connected.`, status.detail || status.status);
    if (!tool) throw new CallFailure(`The ${kind} ${id} has no tool with this name.`, "");
    try {
      return (await active.callTool({ name, arguments: args, ...(meta ? { _meta: meta } : {}) }, undefined, {
        signal,
        timeout: CALL_TIMEOUT_MS,
      })) as CallToolResult;
    } catch (error) {
      const explanation = explain(error);
      if (active === client) await recoverFrom(error);
      throw new CallFailure(
        isSessionLost(error) ? "The server had ended the session, so this call did not run." : "",
        explanation,
      );
    } finally {
      if (!isReadOnly(tool)) onChanged();
    }
  };

  return {
    key: connectionKey(source, host.secrets),
    status: () => ({ ...status, toolCount: listed.length }),
    tools: () => listed,
    call,
    ready: connect(),
    reconnect,
    async close() {
      closed = true;
      await disconnect();
    },
  };
}
