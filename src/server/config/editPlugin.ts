import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { UserError } from "../errors.ts";
import { describeError, pluginFolderPath } from "./load.ts";
import { readNewPlugin } from "./plugin.ts";
import { firstEntries, type PluginFiles } from "./pluginFolder.ts";
import { writeWhole } from "./writeWhole.ts";

export function writeFolder(directory: string, files: PluginFiles) {
  for (const [path, content] of files) {
    mkdirSync(dirname(join(directory, path)), { recursive: true });
    writeWhole(join(directory, path), content);
  }
}

export function replaceFolder(directory: string, stateDirectory: string, write: ((folder: string) => void) | null) {
  const temporary = join(stateDirectory, `replaced-${randomUUID()}`);
  const [next, previous] = [join(temporary, "next"), join(temporary, "previous")];
  mkdirSync(next, { recursive: true });
  try {
    write?.(next);
    mkdirSync(dirname(directory), { recursive: true });
    if (existsSync(directory)) renameSync(directory, previous);
    if (write) renameSync(next, directory);
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

const pathsOf = (directory: string, folder: string) =>
  existsSync(join(directory, folder))
    ? firstEntries(join(directory, folder)).map(({ path }) => `${folder}/${path}`)
    : [];

export async function changePluginFiles(directory: string, id: string, files: PluginFiles): Promise<string[]> {
  try {
    await readNewPlugin(id, files);
  } catch (error) {
    throw new UserError(`Nothing was changed. ${describeError(error)}`);
  }
  const folder = pluginFolderPath(id);
  const before = pathsOf(directory, folder);
  replaceFolder(join(directory, folder), join(directory, "state"), (next) => writeFolder(next, files));
  return [...new Set([...before, ...[...files.keys()].map((path) => `${folder}/${path}`)])];
}

export function removePluginFiles(directory: string, id: string): string[] {
  const folder = pluginFolderPath(id);
  const paths = pathsOf(directory, folder);
  replaceFolder(join(directory, folder), join(directory, "state"), null);
  return paths;
}
