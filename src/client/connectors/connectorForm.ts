import type { AgentIcon } from "../../shared/agents.ts";
import type { ConnectorSettings } from "../../shared/connectors.ts";
import type { LocalServer, McpServer } from "../../shared/mcpServers.ts";

type Reach = "none" | "hosts" | "any";

export type ConnectorForm = {
  name: string;
  description: string;
  icon: AgentIcon;
  type: McpServer["type"];
  url: string;
  command: string;
  args: string;
  image: string;
  reach: Reach;
  hosts: string;
};

const EMPTY = {
  name: "",
  description: "",
  url: "",
  command: "",
  args: "",
  image: "",
  reach: "none",
  hosts: "",
} as const;

const linesOf = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
const reachOf = (hosts: LocalServer["hosts"]): Reach => (hosts === "any" ? "any" : hosts.length > 0 ? "hosts" : "none");

export function toForm({ name, description, icon, server }: ConnectorSettings): ConnectorForm {
  const shared = { ...EMPTY, name, description, icon };
  if (server.type !== "local") return { ...shared, type: server.type, url: server.url };
  const { type, command, args, image = "", hosts } = server;
  return {
    ...shared,
    type,
    command,
    args: args.join("\n"),
    image,
    reach: reachOf(hosts),
    hosts: hosts === "any" ? "" : hosts.join("\n"),
  };
}

export const emptyForm = (type: "local" | "http"): ConnectorForm => ({
  ...EMPTY,
  icon: type === "local" ? "code" : "globe",
  type,
});

function argumentsOf(text: string, original: McpServer | undefined): string[] {
  return original?.type === "local" && original.args.join("\n") === text ? original.args : linesOf(text);
}

function toServer(
  { type, url, command, args, image, reach, hosts }: ConnectorForm,
  original: McpServer | undefined,
  credentials: Record<string, string>,
): McpServer {
  if (type !== "local") return { type, url: url.trim(), headers: credentials };
  const allowed = { none: [], hosts: linesOf(hosts), any: "any" as const }[reach];
  return {
    type,
    command: command.trim(),
    args: argumentsOf(args, original),
    env: credentials,
    hosts: allowed,
    ...(image.trim() ? { image: image.trim() } : {}),
  };
}

export const toSettings = (
  form: ConnectorForm,
  original: ConnectorSettings | undefined,
  credentials: Record<string, string>,
): ConnectorSettings => ({
  name: form.name.trim(),
  description: form.description.trim(),
  icon: form.icon,
  server: toServer(form, original?.server, credentials),
});
