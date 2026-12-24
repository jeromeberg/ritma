import type { McpTool } from "./types.ts";

export const YOU = "~you";

export type LocalServer = {
  type: "local";
  command: string;
  args: string[];
  env: Record<string, string>;
  image?: string;
  hosts: string[] | "any";
};
export type RemoteServer = { type: "http" | "sse"; url: string; headers: Record<string, string> };
export type McpServer = LocalServer | RemoteServer;
export type ServerKind = "plugin" | "connector";
export type ToolLists = Record<string, McpTool[]>;

const variablePart = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]+/g, "_");
export const keyPrefix = (kind: ServerKind, id: string) => `${kind.toUpperCase()}_${variablePart(id)}__`;
export const keyName = (kind: ServerKind, id: string, target: string) => keyPrefix(kind, id) + variablePart(target);

export const LIST_OF = { plugin: "plugins", connector: "connectors" } as const satisfies Record<ServerKind, string>;
