import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { docker } from "./docker.ts";
import { type Guard, guardRules } from "./guard.ts";

const FORWARDER = readFileSync(new URL("./forwarder.py", import.meta.url), "utf8");
const START_LIMIT_MS = 15_000;
const CHECK_PAUSE_MS = 50;

type Route = [address: string, host: string, port: number];

function routesTo(targets: string[]): Route[] {
  const split = targets.map((target) => target.split(":") as [string, string]);
  const hosts = [...new Set(split.map(([host]) => host))];
  return split.map(([host, port]) => [`127.0.1.${hosts.indexOf(host) + 1}`, host, Number(port)]);
}

export const forwardingRules = (networks: string[]) =>
  guardRules(
    networks,
    `
    ct state established,related accept
    meta skuid 0 oifname "lo" ip daddr 127.0.0.11 accept
    meta skuid 0 ip daddr != @blocked accept
    meta skuid 1000 oifname "lo" ip daddr { 127.0.0.1, 127.0.1.0/24 } accept
    reject with icmpx type admin-prohibited`,
  );

export function forwardingOptions(targets: string[]): Pick<Guard, "hosts" | "command" | "memory"> {
  const routes = routesTo([...new Set(targets)]);
  return {
    hosts: [...new Set(routes.map(([address, host]) => `${host}:${address}`))],
    command: ["python3", "-I", "-c", FORWARDER, JSON.stringify(routes)],
    memory: "128m",
  };
}

export async function waitForForwarder(guard: string) {
  const deadline = Date.now() + START_LIMIT_MS;
  while (Date.now() < deadline) {
    const { stdout, stderr } = await docker(["logs", guard]);
    if (stdout.includes("ready")) return;
    if (stderr.includes("Traceback")) break;
    await sleep(CHECK_PAUSE_MS);
  }
  throw new Error("The allowed hosts could not be set up, so this stays off.");
}
