import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { TestContext } from "node:test";

export function captureConsole(t: TestContext): string[] {
  const logged: string[] = [];
  for (const method of ["log", "error", "warn", "info"] as const)
    t.mock.method(console, method, (...args: unknown[]) => void logged.push(args.join(" ")));
  return logged;
}

export const readState = (directory: string): string[] =>
  readdirSync(join(directory, "state")).map((file) => readFileSync(join(directory, "state", file), "latin1"));
