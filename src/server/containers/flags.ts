import type { GlobalConfig } from "../config/schema.ts";

export type ContainerLimits = GlobalConfig["limits"]["container"];

export function instanceLabel(instance: string): string {
  return `app.instance=${instance}`;
}

export function confinementFlags(instance: string, limits: ContainerLimits, network: string): string[] {
  return [
    "--init",
    "--label",
    instanceLabel(instance),
    "--user",
    "1000:1000",
    "--cap-drop",
    "ALL",
    "--security-opt",
    "no-new-privileges",
    "--read-only",
    "--tmpfs",
    "/tmp:exec,size=1g",
    "--pids-limit",
    String(limits.processes),
    "--memory",
    limits.memory,
    "--memory-swap",
    limits.memory,
    "--cpus",
    String(limits.cpus),
    "--network",
    network,
  ];
}
