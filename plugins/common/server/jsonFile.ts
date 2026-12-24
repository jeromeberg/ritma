import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { writeAtomically } from "./writeAtomically.ts";

export type JsonFile<Content> = { content: Content; save(): void };

export function openJsonFile<Content>(path: string, empty: Content): JsonFile<Content> {
  mkdirSync(dirname(path), { recursive: true });
  const content = existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as Content) : empty;
  return { content, save: () => writeAtomically(path, JSON.stringify(content, null, 2)) };
}
