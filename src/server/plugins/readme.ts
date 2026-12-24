import { PLUGIN_README } from "../../shared/plugins.ts";
import type { PluginConfig } from "../config/plugin.ts";

export const readmeOf = async ({ files, folder }: PluginConfig): Promise<string | null> =>
  files.includes(PLUGIN_README) ? (await folder.read(PLUGIN_README)).toString("utf8") : null;
