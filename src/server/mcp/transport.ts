import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { LocalServer, McpServer, RemoteServer } from "../../shared/mcpServers.ts";
import type { Secrets } from "../config/secrets.ts";
import { dockerStream } from "../containers/docker.ts";
import type { ContainerLimits } from "../containers/flags.ts";
import type { Containers } from "../containers/open.ts";
import { limitedFetch } from "./limitedFetch.ts";
import { signedInFetch } from "./signedInFetch.ts";
import type { SignInStore } from "./signInStore.ts";
import type { ServerSource } from "./sources.ts";
import { stdioTransport } from "./stdioTransport.ts";
import { createTrafficLimit } from "./trafficLimit.ts";

export type ServerHost = {
  owner: string;
  isTrial: boolean;
  containers: Containers;
  limits: ContainerLimits;
  secrets: Pick<Secrets, "get">;
  signIns: SignInStore;
};
type OpenedTransport = { transport: Transport; errorOutput(): string; stop(): Promise<void> };

export const secretNamesOf = (server: McpServer): string[] =>
  Object.values(server.type === "local" ? server.env : server.headers);

export const hasAuthorization = (server: McpServer): boolean =>
  server.type !== "local" && Object.keys(server.headers).some((name) => name.toLowerCase() === "authorization");

function resolveSecrets(names: Record<string, string>, secrets: ServerHost["secrets"]): Record<string, string> {
  return Object.fromEntries(
    Object.entries(names).map(([target, variable]) => {
      const value = secrets.get(variable);
      if (value === undefined) throw new Error(`${variable} is missing from secrets.env`);
      return [target, value];
    }),
  );
}

async function openLocal(
  source: ServerSource,
  server: LocalServer,
  { owner, isTrial, containers, limits, secrets }: ServerHost,
): Promise<OpenedTransport> {
  const environment = resolveSecrets(server.env, secrets);
  const { id, stop } = await containers.mcpServers.create({ source, server, owner, isTrial, limits, environment });
  const transport = stdioTransport(() => dockerStream(["start", "--attach", "--interactive", id]));
  return { transport, errorOutput: transport.errorOutput, stop };
}

function openRemote(
  { id }: ServerSource,
  server: RemoteServer,
  { owner, secrets, signIns }: ServerHost,
): OpenedTransport {
  const headers = resolveSecrets(server.headers, secrets);
  const traffic = createTrafficLimit();
  let problem = "";
  const abandon = (error: Error) => {
    problem = error.message;
    void transport.close().catch(() => undefined);
  };
  const fetchAnswer = hasAuthorization(server) ? fetch : signedInFetch(signIns, { owner, id }, server.url);
  const options = { requestInit: { headers }, fetch: limitedFetch(fetchAnswer, traffic, abandon) };
  const url = new URL(server.url);
  const transport =
    server.type === "sse" ? new SSEClientTransport(url, options) : new StreamableHTTPClientTransport(url, options);
  transport.onmessage = () => {
    try {
      traffic.count(1, 0);
    } catch (error) {
      abandon(error as Error);
      throw error;
    }
  };
  return { transport, errorOutput: () => problem, stop: async () => undefined };
}

export async function openTransport(source: ServerSource, host: ServerHost): Promise<OpenedTransport> {
  const { server } = source;
  return server.type === "local" ? openLocal(source, server, host) : openRemote(source, server, host);
}
