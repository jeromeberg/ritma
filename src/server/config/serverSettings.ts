import { z } from "zod";
import { AGENT_ICONS } from "../../shared/agents.ts";
import { keyPrefix, type ServerKind } from "../../shared/mcpServers.ts";
import { environmentName } from "./names.ts";

const MAX_HOSTS = 50;
const HOST_LABEL = "[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?";
const LAST_LABEL = "[a-z]([a-z0-9-]{0,61}[a-z0-9])?";
const HOST = new RegExp(`^(?=.{1,253}:)(${HOST_LABEL}\\.)+${LAST_LABEL}:[1-9][0-9]{0,4}$`);
const USED_BY_DOCKER = /^(PATH|HOME|GODEBUG|(DOCKER|XDG|LD|DYLD|SSH)_.*|.*_PROXY)$/i;

const host = z
  .string()
  .regex(HOST, "write it as name:port with a full domain name, for example imap.example.com:993")
  .refine((text) => Number(text.split(":")[1]) <= 65_535, "the port is too high");
const variableTarget = z
  .string()
  .regex(/^[^\s=]+$/, "is not the name of a variable")
  .refine((name) => !USED_BY_DOCKER.test(name), "this variable cannot be set here");

function ownKey(kind: ServerKind, id: string) {
  const prefix = keyPrefix(kind, id);
  return environmentName.refine(
    (name) => name.length > prefix.length && name.startsWith(prefix),
    `must start with ${prefix}`,
  );
}

export const aboutFields = {
  name: z.string().trim().min(1).max(60),
  description: z.string().max(500).default(""),
  icon: z.enum(AGENT_ICONS).default("wrench"),
};

export const localServer = (kind: ServerKind, id: string) =>
  z.strictObject({
    type: z.literal("local"),
    command: z.string().min(1),
    args: z.array(z.string()).default([]),
    env: z.record(variableTarget, ownKey(kind, id)).default({}),
    hosts: z.union([z.literal("any"), z.array(host).max(MAX_HOSTS)]).default([]),
    image: z
      .string()
      .regex(/^[^\s-]\S*$/, "write the name of a Docker image")
      .optional(),
  });

const remoteServer = (kind: ServerKind, id: string) =>
  z.strictObject({
    type: z.enum(["http", "sse"]),
    url: z.url({ protocol: /^https?$/ }),
    headers: z.record(z.string(), ownKey(kind, id)).default({}),
  });

export const anyServer = (kind: ServerKind, id: string) =>
  z.discriminatedUnion("type", [localServer(kind, id), remoteServer(kind, id)]);
