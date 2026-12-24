import { createHash } from "node:crypto";
import { constants, lstatSync, readdirSync } from "node:fs";
import { open } from "node:fs/promises";
import { join } from "node:path";
import { PLUGIN_FILE, PLUGIN_IMAGES, PLUGIN_README, PLUGIN_SKILL, PLUGIN_VIEW } from "../../shared/plugins.ts";

export type PluginFiles = Map<string, Buffer>;
export type FolderEntry = { path: string; size: number; isFile: boolean; stamp?: string };
export type PluginFolder = { list(): Promise<FolderEntry[]>; read(path: string): Promise<Buffer> };

export const MAX_PLUGIN_FILES = 200;
export const MAX_PLUGIN_BYTES = 20 * 1024 * 1024;
export const CODE_FOLDER = "server/";
const MAX_PATH_CHARACTERS = 300;
const IGNORED = ".DS_Store";
const OWN_FILES = [PLUGIN_FILE, PLUGIN_VIEW, PLUGIN_SKILL, PLUGIN_README];
const IMAGE_FILE = /\.(png|jpe?g|gif|webp)$/i;
const UNSAFE_NAME = /^\.{0,2}$|^\.git|[\p{Cc}\p{Cf}\\]/iu;

const isImage = (path: string) => path.startsWith(PLUGIN_IMAGES) && IMAGE_FILE.test(path);
const comparable = (path: string) => path.normalize("NFC").toLowerCase();

export function checkPluginPaths(files: Pick<FolderEntry, "path" | "size">[]) {
  if (files.length > MAX_PLUGIN_FILES) throw new Error(`A plugin can have at most ${MAX_PLUGIN_FILES} files`);
  if (files.reduce((total, { size }) => total + size, 0) > MAX_PLUGIN_BYTES)
    throw new Error(`A plugin can have at most ${MAX_PLUGIN_BYTES / 1024 / 1024} MB`);
  if (new Set(files.map(({ path }) => comparable(path))).size < files.length)
    throw new Error("Two files have the same name");
  for (const { path } of files) {
    const isExpected = OWN_FILES.includes(path) || path.startsWith(CODE_FOLDER) || isImage(path);
    if (!isExpected)
      throw new Error(
        `${path} does not belong in a plugin. It can have ${OWN_FILES.join(", ")}, PNG, JPG, GIF and WebP pictures in ${PLUGIN_IMAGES} and files in ${CODE_FOLDER}`,
      );
    if (path.length > MAX_PATH_CHARACTERS || path.split("/").some((name) => UNSAFE_NAME.test(name)))
      throw new Error(`The file name ${JSON.stringify(path)} cannot be used`);
  }
}

export async function listPluginFiles(folder: PluginFolder): Promise<FolderEntry[]> {
  const entries = await folder.list();
  const special = entries.find(({ isFile }) => !isFile);
  if (special) throw new Error(`${special.path} is a link or a special file, which a plugin cannot have`);
  checkPluginPaths(entries);
  return entries.sort((a, b) => (a.path < b.path ? -1 : 1));
}

function* walkFolder(directory: string, inside = ""): Generator<FolderEntry> {
  for (const entry of readdirSync(join(directory, inside), { withFileTypes: true })) {
    if (entry.name === IGNORED) continue;
    const path = inside + entry.name;
    if (entry.isDirectory()) {
      yield* walkFolder(directory, `${path}/`);
      continue;
    }
    const stats = lstatSync(join(directory, path), { throwIfNoEntry: false });
    if (stats)
      yield {
        path,
        size: stats.size,
        isFile: stats.isFile(),
        stamp: `${stats.ino}:${stats.size}:${stats.mtimeMs}:${stats.ctimeMs}`,
      };
  }
}

export function firstEntries(directory: string, count = MAX_PLUGIN_FILES + 1): FolderEntry[] {
  const entries: FolderEntry[] = [];
  for (const entry of walkFolder(directory)) {
    if (entries.push(entry) === count) break;
  }
  return entries;
}

export function diskFolder(directory: string): PluginFolder {
  return {
    list: async () => firstEntries(directory),
    async read(path) {
      const file = await open(join(directory, path), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      try {
        return await file.readFile();
      } finally {
        await file.close();
      }
    },
  };
}

export function memoryFolder(files: PluginFiles): PluginFolder {
  return {
    list: async () => [...files].map(([path, content]) => ({ path, size: content.length, isFile: true })),
    async read(path) {
      const content = files.get(path);
      if (!content) throw new Error(`${path} is missing`);
      return content;
    },
  };
}

export async function readPluginFiles(folder: PluginFolder): Promise<PluginFiles> {
  const entries = await listPluginFiles(folder);
  return new Map(await Promise.all(entries.map(async ({ path }) => [path, await folder.read(path)] as const)));
}

export const hashOf = (content: Uint8Array | string): string => createHash("sha256").update(content).digest("hex");

export const combinedHash = (hashes: [string, string][]): string =>
  hashOf(JSON.stringify(hashes.toSorted(([a], [b]) => (a < b ? -1 : 1))));

export const hashOfFiles = (files: PluginFiles): string =>
  combinedHash([...files].map(([path, content]) => [path, hashOf(content)]));
