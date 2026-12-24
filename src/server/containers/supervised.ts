import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { docker } from "./docker.ts";

const SUPERVISOR = readFileSync(new URL("./supervisor.py", import.meta.url), "utf8");
const STOP_LIMIT_MS = 10_000;
const CHECK_PAUSE_MS = 50;

const markOf = (name: string) => `supervised=${name}`;

export const supervisorUser = (isComputer: boolean) => (isComputer ? "0:0" : "1000:1000");

export const supervised = (name: string, command: string[]) => [
  "python3",
  "-I",
  "-X",
  markOf(name),
  "-c",
  SUPERVISOR,
  ...command,
];

export async function stopSupervised(container: string, name: string, isComputer: boolean) {
  const find = (program: string[]) =>
    docker(["exec", "--user", supervisorUser(isComputer), container, ...program, "--full", "--", markOf(name)], {
      timeoutSeconds: 5,
    });
  const deadline = Date.now() + STOP_LIMIT_MS;
  await find(["pkill", "-TERM"]);
  while (Date.now() < deadline) {
    if ((await find(["pgrep"])).code !== 0) return;
    await sleep(CHECK_PAUSE_MS);
  }
  throw new Error("Some programs could not be stopped. Restart the computer or the server to end them.");
}
