import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { basename, join } from "node:path";
import { writeAtomically } from "../../../common/server/writeAtomically.ts";
import { GONE, type Store } from "./store.ts";

export function openLocalStore(folder: string): Store {
  mkdirSync(folder, { recursive: true });
  const pathOf = (name: string) => join(folder, basename(name));
  const read = (name: string) => ({ name, data: readFileSync(pathOf(name), "utf8") });
  return {
    list: async () =>
      readdirSync(folder)
        .filter((name) => name.endsWith(".ics"))
        .map(read),
    async get(name) {
      if (!name.endsWith(".ics") || !existsSync(pathOf(name))) throw new Error(GONE);
      return read(name);
    },
    create: async (name, data) => writeAtomically(pathOf(name), data),
    replace: async ({ name }, data) => writeAtomically(pathOf(name), data),
    remove: async ({ name }) => rmSync(pathOf(name), { force: true }),
  };
}
