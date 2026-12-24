import { parse } from "yaml";
import { PLUGIN_FILE, PLUGIN_README, PLUGIN_SKILL, PLUGIN_VIEW, type PluginManifest } from "../../shared/plugins.ts";
import {
  CODE_FOLDER,
  combinedHash,
  type FolderEntry,
  hashOf,
  listPluginFiles,
  memoryFolder,
  type PluginFiles,
  type PluginFolder,
} from "./pluginFolder.ts";
import { serverIdentifier } from "./names.ts";
import { pluginManifestSchema } from "./pluginManifest.ts";
import type { Skill } from "./schema.ts";
import { parseSkill } from "./skill.ts";

export type PluginConfig = {
  id: string;
  manifest: PluginManifest;
  skill: Skill | undefined;
  files: string[];
  hash: string;
  codeHash: string | undefined;
  viewHash: string;
  folder: PluginFolder;
};

export type HashCache = Map<string, string>;

const MAX_TEXT_BYTES = 100_000;
const NEEDS_VIEW = `${PLUGIN_VIEW} is missing. A plugin adds a screen to the app. To only link agents to a service or a program, use a connector.`;

async function hashEntry(
  folder: PluginFolder,
  { path, stamp }: FolderEntry,
  known: HashCache,
): Promise<[string, string]> {
  const key = stamp && `${path}:${stamp}`;
  const hash = (key && known.get(key)) || hashOf(await folder.read(path));
  if (key) known.set(key, hash);
  return [path, hash];
}

export async function readPlugin(
  id: string,
  folder: PluginFolder,
  known: HashCache = new Map(),
): Promise<PluginConfig> {
  serverIdentifier.parse(id);
  const entries = await listPluginFiles(folder);
  const files = entries.map(({ path }) => path);
  const manifestEntry = entries.find(({ path }) => path === PLUGIN_FILE);
  if (manifestEntry && !files.includes(PLUGIN_VIEW)) throw new Error(NEEDS_VIEW);
  if (!manifestEntry) throw new Error(`${PLUGIN_FILE} is missing`);
  const tooLarge = entries.find(
    ({ path, size }) => [PLUGIN_FILE, PLUGIN_README].includes(path) && size > MAX_TEXT_BYTES,
  );
  if (tooLarge) throw new Error(`${tooLarge.path} is too large`);
  const text = async (path: string) => (await folder.read(path)).toString("utf8");
  const manifest = pluginManifestSchema(id).parse(parse(await text(PLUGIN_FILE)) ?? {});
  const hashes = await Promise.all(entries.map((entry) => hashEntry(folder, entry, known)));
  const code = hashes.filter(([path]) => path.startsWith(CODE_FOLDER));
  return {
    id,
    manifest,
    files,
    skill: files.includes(PLUGIN_SKILL) ? parseSkill(await text(PLUGIN_SKILL)) : undefined,
    hash: combinedHash(hashes),
    codeHash: code.length > 0 ? combinedHash(code) : undefined,
    viewHash: new Map(hashes).get(PLUGIN_VIEW)!,
    folder,
  };
}

export async function readNewPlugin(id: string, files: PluginFiles): Promise<PluginConfig> {
  const plugin = await readPlugin(id, memoryFolder(files));
  const missing = (["version", "author"] as const).find((field) => plugin.manifest[field] === undefined);
  if (missing) throw new Error(`${PLUGIN_FILE} needs ${missing}`);
  return plugin;
}
