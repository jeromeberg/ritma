import type { Plugin } from "vite";

export type PluginBuild = {
  viewPlugins?: Plugin[];
  serverPlugins?: Plugin[];
  addFiles?: (output: string) => Promise<void>;
  licensedPackages?: string[];
};
