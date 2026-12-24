import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { APP_NAME } from "../../shared/app.ts";
import { writeFolder } from "../config/editPlugin.ts";
import type { PluginConfig } from "../config/plugin.ts";
import { CODE_FOLDER, hashOf, hashOfFiles, type PluginFiles } from "../config/pluginFolder.ts";
import { createLocks } from "../locks.ts";
import { AGENT_IMAGE, docker, dockerOrThrow, imageProblem } from "./docker.ts";

const REPOSITORY = `${APP_NAME}-plugin`;
const HASH_LENGTH = 16;
const TRIAL = "_trial";

export type PluginImages = {
  prepare(plugin: PluginConfig | undefined, base: string | undefined, isTrial: boolean): Promise<string>;
  forgetTrial(pluginId: string): void;
  removeUnused(isInstalled: (pluginId: string) => boolean): Promise<void>;
};

const instructionsFor = (base: string) => `FROM ${base}\nCOPY --chmod=0555 server /plugin/server\nWORKDIR /plugin\n`;

async function codeOf(plugin: PluginConfig): Promise<PluginFiles> {
  const paths = plugin.files.filter((path) => path.startsWith(CODE_FOLDER));
  const files = new Map(await Promise.all(paths.map(async (path) => [path, await plugin.folder.read(path)] as const)));
  if (hashOfFiles(files) !== plugin.codeHash) throw new Error("The files changed while they were read");
  return files;
}

async function imageId(image: string): Promise<string | undefined> {
  const { code, stdout } = await docker(["image", "inspect", "--format", "{{.Id}}", image]);
  return code === 0 ? stdout.trim() : undefined;
}

async function ensureBase(base: string, isTrial: boolean): Promise<string> {
  const found = await imageId(base);
  if (found) return found;
  if (base === AGENT_IMAGE) throw new Error(await imageProblem(base));
  if (isTrial)
    throw new Error(`The image ${base} is not on this machine. It is only downloaded when the plugin is installed.`);
  await dockerOrThrow(["pull", "--quiet", base]);
  return (await imageId(base)) ?? base;
}

export function openPluginImages(instance: string): PluginImages {
  const lock = createLocks();
  const label = `app.plugin=${instance}`;
  const current = new Map<string, string>();

  const build = async (plugin: PluginConfig, base: string, tag: string) => {
    const directory = mkdtempSync(join(tmpdir(), `${APP_NAME}-plugin-`));
    try {
      writeFolder(directory, await codeOf(plugin));
      await dockerOrThrow(
        ["build", "--quiet", "--network", "none", "--tag", tag, "--label", label, "--file", "-", directory],
        { input: instructionsFor(base) },
      );
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  };

  return {
    prepare: (plugin, base = AGENT_IMAGE, isTrial) =>
      lock("images", async () => {
        const baseId = await ensureBase(base, isTrial);
        if (!plugin?.codeHash) return base;
        const owner = `${plugin.id}${isTrial ? TRIAL : ""}`;
        const version = hashOf(`${baseId} ${plugin.codeHash}`).slice(0, HASH_LENGTH);
        const tag = `${REPOSITORY}:${instance}-${owner}.${version}`;
        if (!(await imageId(tag))) await build(plugin, base, tag);
        current.set(owner, tag);
        return tag;
      }),
    forgetTrial: (pluginId) => void current.delete(pluginId + TRIAL),
    removeUnused: (isInstalled) =>
      lock("images", async () => {
        const listed = await dockerOrThrow([
          "image",
          "ls",
          "--filter",
          `label=${label}`,
          "--format",
          "{{.Repository}}:{{.Tag}}",
        ]);
        const isUsed = (tag: string) => {
          const owner = tag.slice(`${REPOSITORY}:${instance}-`.length, tag.lastIndexOf("."));
          const latest = current.get(owner);
          return latest === undefined
            ? isInstalled(owner)
            : latest === tag && (owner.endsWith(TRIAL) || isInstalled(owner));
        };
        const unused = listed.split("\n").filter((tag) => tag !== "" && !isUsed(tag));
        for (const tag of unused) await docker(["image", "rm", tag]);
      }),
  };
}
