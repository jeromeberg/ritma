import {
  cpSync,
  existsSync,
  globSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { build, type Rolldown } from "vite";
import { parse } from "yaml";
import type { PluginBuild } from "./pluginBuild.ts";

type Bundle = { files: Rolldown.RolldownOutput["output"]; modules: string[] };

const ROOT = resolve(import.meta.dirname, "..");
const PLUGINS = join(ROOT, "plugins");
const COPIED = ["plugin.yaml", "skill.md", "README.md", "images"];
const USED_BY_ALL_PAGES = "@fontsource-variable/instrument-sans";
const MAX_PLUGIN_BYTES = 20 * 1024 * 1024;
const MAX_PLUGIN_FILES = 200;
const LICENCE_FILE = /^(licen[cs]e|copying|notice|third-party-notices)/i;

async function bundle(options: Parameters<typeof build>[0]): Promise<Bundle> {
  const result = (await build({ configFile: false, logLevel: "warn", ...options })) as Rolldown.RolldownOutput;
  const files = result.output;
  return { files, modules: files.flatMap((file) => (file.type === "chunk" ? file.moduleIds : [])) };
}

function contentOf(files: Bundle["files"], extension: string): string {
  const matches = files.filter(({ fileName }) => fileName.endsWith(extension));
  const [file] = matches;
  if (matches.length !== 1 || !file) throw new Error(`Expected one ${extension} file, found ${matches.length}`);
  return file.type === "chunk" ? file.code : String(file.source);
}

function toPage(title: string, script: string, style: string): string {
  const safeScript = script.replaceAll("</script", "<\\/script").replaceAll("<!--", "<\\!--");
  return `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width">\n<title>${title}</title>\n<style>${style}</style>\n</head>\n<body>\n<div id="app"></div>\n<script type="module">${safeScript}</script>\n</body>\n</html>\n`;
}

const nameOf = (source: string): string =>
  (parse(readFileSync(join(source, "plugin.yaml"), "utf8")) as { name: string }).name;

async function buildView(source: string, output: string, plugins: PluginBuild["viewPlugins"] = []): Promise<string[]> {
  const { files, modules } = await bundle({
    root: join(source, "view"),
    plugins: [...plugins, react()],
    build: {
      write: false,
      target: "esnext",
      assetsInlineLimit: Number.MAX_SAFE_INTEGER,
      cssCodeSplit: false,
      modulePreload: false,
      chunkSizeWarningLimit: 10_000,
      rolldownOptions: { input: join(source, "view/main.tsx"), output: { codeSplitting: false } },
    },
  });
  writeFileSync(join(output, "view.html"), toPage(nameOf(source), contentOf(files, ".js"), contentOf(files, ".css")));
  return modules;
}

async function buildServer(
  source: string,
  output: string,
  plugins: PluginBuild["serverPlugins"] = [],
): Promise<string[]> {
  const entry = join(source, "server/index.ts");
  if (!existsSync(entry)) return [];
  const { files, modules } = await bundle({
    root: source,
    plugins,
    ssr: { noExternal: true },
    build: {
      write: false,
      ssr: entry,
      target: "node24",
      minify: false,
      rolldownOptions: { output: { format: "es", codeSplitting: false, entryFileNames: "index.js" } },
    },
  });
  writeFileSync(join(output, "server/index.mjs"), contentOf(files, ".js"));
  return modules;
}

function packageFolder(module: string): string | null {
  const [, folder] = /^\0?(.*\/node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(module) ?? [];
  return folder ?? null;
}

function licencesOf(folder: string): string {
  const { name, version, license } = JSON.parse(readFileSync(join(folder, "package.json"), "utf8")) as {
    name: string;
    version: string;
    license?: string;
  };
  const texts = readdirSync(folder)
    .filter((file) => LICENCE_FILE.test(file))
    .sort()
    .map((file) => readFileSync(join(folder, file), "utf8").trim());
  return [`${"=".repeat(80)}\n${name} ${version} (${license ?? "see below"})`, ...texts].join("\n\n");
}

function writeLicences(output: string, modules: string[], licensedPackages: string[] = []): void {
  const named = [USED_BY_ALL_PAGES, ...licensedPackages].map((name) => join(ROOT, "node_modules", name));
  const folders = new Set([...named, ...modules.map(packageFolder).filter((folder) => folder !== null)]);
  writeFileSync(join(output, "server/LICENSES.txt"), `${[...folders].sort().map(licencesOf).join("\n\n")}\n`);
}

function checkPluginSize(output: string): void {
  const files = readdirSync(output, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  const bytes = files.reduce((sum, { parentPath, name }) => sum + statSync(join(parentPath, name)).size, 0);
  if (files.length > MAX_PLUGIN_FILES)
    throw new Error(`The plugin has ${files.length} files. At most ${MAX_PLUGIN_FILES} are allowed.`);
  if (bytes > MAX_PLUGIN_BYTES)
    throw new Error(
      `The plugin takes ${(bytes / 1024 / 1024).toFixed(1)} MB. At most ${MAX_PLUGIN_BYTES / 1024 / 1024} MB are allowed.`,
    );
}

async function ownStepsOf(source: string): Promise<PluginBuild> {
  const file = join(source, "build.ts");
  return existsSync(file) ? ((await import(file)) as { default: PluginBuild }).default : {};
}

async function buildPlugin(source: string): Promise<void> {
  const { viewPlugins, serverPlugins, addFiles, licensedPackages } = await ownStepsOf(source);
  const output = join(source, "dist");
  rmSync(output, { recursive: true, force: true });
  mkdirSync(join(output, "server"), { recursive: true });
  for (const path of COPIED.filter((each) => existsSync(join(source, each))))
    cpSync(join(source, path), join(output, path), { recursive: true });
  const [viewModules, serverModules] = await Promise.all([
    buildView(source, output, viewPlugins),
    buildServer(source, output, serverPlugins),
    addFiles?.(output),
  ]);
  writeLicences(output, [...viewModules, ...serverModules], licensedPackages);
  checkPluginSize(output);
  console.log(`Built the plugin in ${output}`);
}

const sources = globSync("*/plugin.yaml", { cwd: PLUGINS })
  .map((path) => join(PLUGINS, dirname(path)))
  .sort();
for (const source of sources) await buildPlugin(source);
