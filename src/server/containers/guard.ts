import { networkInterfaces } from "node:os";
import { PRIVATE_NETWORKS } from "../privateNetworks.ts";
import { COMPUTER_IMAGE, docker, dockerOrThrow } from "./docker.ts";

const NAME_SERVERS = ["1.1.1.1", "9.9.9.9"];

export type Guard = {
  name: string;
  label: string;
  hostname: string;
  hosts?: string[];
  command?: string[];
  memory?: string;
};

export function hostNetworks(): string[] {
  const addresses = Object.values(networkInterfaces()).flatMap((list) => list ?? []);
  return [...new Set(addresses.flatMap(({ family, cidr }) => (family === "IPv4" && cidr ? [cidr] : [])))].sort();
}

export const guardRules = (networks: string[], outputRules: string) => `
table inet guard
delete table inet guard
table inet guard {
  set blocked {
    type ipv4_addr
    flags interval
    auto-merge
    elements = { ${[...PRIVATE_NETWORKS, ...networks].join(", ")} }
  }
  chain output {
    type filter hook output priority 0; policy drop;
${outputRules}
  }
  chain input {
    type filter hook input priority 0; policy drop;
    iifname "lo" accept
    ct state established,related accept
  }
  chain forward {
    type filter hook forward priority 0; policy drop;
  }
}
`;

export const internetRules = (networks: string[]) =>
  guardRules(
    networks,
    `
    oifname "lo" accept
    meta nfproto ipv6 reject with icmpx type admin-prohibited
    ip daddr @blocked reject with icmpx type admin-prohibited
    accept`,
  );

const BLOCK_ALL =
  "table inet guard { chain output { type filter hook output priority 0; policy drop; }; chain input { type filter hook input priority 0; policy drop; }; }";
const BLOCK_THEN_RUN = `nft '${BLOCK_ALL}' && exec "$@"`;

export async function applyRules(name: string, rules: string) {
  const { code, stderr } = await docker(["exec", "--interactive", name, "nft", "--file", "-"], { input: rules });
  if (code !== 0) throw new Error(`The network block could not be set, so this stays off. ${stderr.trim()}`);
}

async function createGuard({
  name,
  label,
  hostname,
  hosts = [],
  command = ["sleep", "infinity"],
  memory = "64m",
}: Guard) {
  if ((await docker(["network", "inspect", name])).code !== 0)
    await dockerOrThrow(["network", "create", "--label", label, name]);
  await dockerOrThrow([
    "create",
    "--name",
    name,
    "--label",
    label,
    "--hostname",
    hostname,
    "--init",
    "--user",
    "0:0",
    "--cap-drop",
    "ALL",
    "--cap-add",
    "NET_ADMIN",
    "--security-opt",
    "no-new-privileges",
    "--read-only",
    "--memory",
    memory,
    "--memory-swap",
    memory,
    "--pids-limit",
    "32",
    "--network",
    name,
    ...NAME_SERVERS.flatMap((address) => ["--dns", address]),
    ...hosts.flatMap((host) => ["--add-host", host]),
    COMPUTER_IMAGE,
    "sh",
    "-c",
    BLOCK_THEN_RUN,
    "guard",
    ...command,
  ]);
}

export async function startGuard(guard: Guard, exists: boolean, rules: string) {
  const hasStarted = exists && (await docker(["start", guard.name])).code === 0;
  if (!hasStarted) {
    await docker(["rm", "--force", guard.name]);
    await createGuard(guard);
    await dockerOrThrow(["start", guard.name]);
  }
  await applyRules(guard.name, rules);
}
