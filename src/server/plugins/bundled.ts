import { globSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { type BundledPlugin, PLUGIN_FILE } from "../../shared/plugins.ts";
import type { ConfigProblem } from "../../shared/types.ts";
import type { App } from "../app.ts";
import { describeError } from "../config/load.ts";
import { type HashCache, type PluginConfig, readPlugin } from "../config/plugin.ts";
import { diskFolder, readPluginFiles } from "../config/pluginFolder.ts";
import { UserError } from "../errors.ts";

const DIRECTORY = fileURLToPath(new URL("../../../plugins", import.meta.url));

export type BundledPlugins = {
  list(): Promise<BundledPlugin[]>;
  find(id: string): Promise<PluginConfig | undefined>;
  install(id: string): Promise<void>;
  problems(): ConfigProblem[];
};

const problemOf = (id: string, error: unknown): ConfigProblem => ({
  path: `Bundled plugin ${id}`,
  message: `It cannot be offered. ${describeError(error)}`,
});

export function openBundledPlugins(app: App, directory = DIRECTORY): BundledPlugins {
  const hashes: HashCache = new Map();
  let problems: ConfigProblem[] = [];

  const readAll = async (): Promise<PluginConfig[]> => {
    const found: ConfigProblem[] = [];
    const read = (folder: string) => {
      const id = basename(dirname(folder));
      return readPlugin(id, diskFolder(join(directory, folder)), hashes).catch(
        (error) => void found.push(problemOf(id, error)),
      );
    };
    const folders = globSync(`*/dist/${PLUGIN_FILE}`, { cwd: directory })
      .map((path) => dirname(path))
      .sort();
    const plugins = await Promise.all(folders.map(read));
    found.sort((a, b) => (a.path < b.path ? -1 : 1));
    const hasChanged = !isDeepStrictEqual(found, problems);
    problems = found;
    if (hasChanged) app.changed();
    return plugins.filter((plugin) => plugin !== undefined);
  };
  void readAll().catch((error) => app.reportError(`The bundled plugins could not be read: ${describeError(error)}`));

  const find = async (id: string) => (await readAll()).find((plugin) => plugin.id === id);

  return {
    find,
    problems: () => problems,
    async list() {
      return (await readAll()).map(({ id, hash, manifest }) => {
        const installed = app.config.plugins.get(id);
        return {
          ...manifest,
          id,
          isInstalled: installed !== undefined,
          hasUpdate: installed !== undefined && installed.hash !== hash,
        };
      });
    },
    async install(id) {
      const bundled = await find(id);
      if (!bundled) throw new UserError(`There is no plugin ${id} to install`);
      const files = await readPluginFiles(bundled.folder);
      await app.config.changePlugin(id, () => files, `Install the plugin ${id}`);
    },
  };
}
