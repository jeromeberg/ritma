import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { build, type Plugin, type Rolldown } from "vite";

type LockedPackage = { resolved: string; integrity: string };

const ROOT = resolve(import.meta.dirname, "..");
const SOURCE = join(ROOT, "plugins/spreadsheet");
const OUTPUT = join(SOURCE, "dist");
const CACHE = join(ROOT, "node_modules/.cache/plugins");
const ARCHITECTURES = ["arm64", "x64"];
const MAX_PLUGIN_BYTES = 20 * 1024 * 1024;
const MAX_PLUGIN_FILES = 200;
const LICENCE_FILE = /^(licen[cs]e|copying|notice|third-party-notices)/i;

const nativeFile = (platform: string) => `nodejs.${platform}.node`;

const nativeEngine: Plugin = {
  name: "native-engine",
  enforce: "pre",
  resolveId: (id) => (id === "@ironcalc/nodejs" ? "\0native-engine" : null),
  load: (id) =>
    id !== "\0native-engine" ? null : [
      'import { createRequire } from "node:module";',
      'import { existsSync } from "node:fs";',
      "const file = `nodejs.linux-${process.arch}-gnu.node`;",
      'if (!existsSync(new URL(file, import.meta.url))) throw new Error(`This plugin was built for another processor: ${file} is missing. Run "npm run build:plugins" on this machine and update the plugin.`);',
      "const engine = createRequire(import.meta.url)(`./${file}`);",
      "export const { UserModel, columnNameFromNumber, columnNumberFromName, getSupportedLocales } = engine;",
    ].join("\n"),
};

function replaceOnce(code: string, wanted: string, replacement: string): string {
  if (code.split(wanted).length !== 2) throw new Error(`IronCalc changed: expected exactly one "${wanted}". Check scripts/build-plugins.ts.`);
  return code.split(wanted).join(replacement);
}

const embeddableGrid: Plugin = {
  name: "embeddable-grid",
  enforce: "pre",
  transform(code, id) {
    if (id.endsWith("@ironcalc/workbook/dist/ironcalc.js")) return replaceOnce(code, "workbookState: new Jo()", "workbookState: T(() => new Jo())[0]");
    if (id.endsWith("@ironcalc/wasm/wasm.js")) return replaceOnce(code, "new URL('wasm_bg.wasm', import.meta.url)", "undefined");
    return null;
  },
};

type Bundle = { files: Rolldown.RolldownOutput["output"]; modules: string[] };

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

function toPage(script: string, style: string): string {
  const safeScript = script.replaceAll("</script", "<\\/script").replaceAll("<!--", "<\\!--");
  return `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width">\n<title>Spreadsheets</title>\n<style>${style}</style>\n</head>\n<body>\n<div id="app"></div>\n<script type="module">${safeScript}</script>\n</body>\n</html>\n`;
}

async function buildView(): Promise<string[]> {
  const { files, modules } = await bundle({
    root: join(SOURCE, "view"),
    plugins: [embeddableGrid, react()],
    build: {
      write: false, target: "esnext", assetsInlineLimit: Number.MAX_SAFE_INTEGER, cssCodeSplit: false, modulePreload: false, chunkSizeWarningLimit: 10_000,
      rolldownOptions: { input: join(SOURCE, "view/main.tsx"), output: { codeSplitting: false } },
    },
  });
  writeFileSync(join(OUTPUT, "view.html"), toPage(contentOf(files, ".js"), contentOf(files, ".css")));
  return modules;
}

async function buildServer(): Promise<string[]> {
  const { files, modules } = await bundle({
    root: SOURCE,
    plugins: [nativeEngine],
    ssr: { noExternal: true },
    build: { write: false, ssr: join(SOURCE, "server/index.ts"), target: "node24", minify: false, rolldownOptions: { output: { format: "es", codeSplitting: false, entryFileNames: "index.js" } } },
  });
  writeFileSync(join(OUTPUT, "server/index.mjs"), contentOf(files, ".js"));
  return modules;
}

function lockedPackage(name: string): LockedPackage {
  const lock = JSON.parse(readFileSync(join(ROOT, "package-lock.json"), "utf8")) as { packages: Record<string, LockedPackage> };
  const locked = lock.packages[`node_modules/${name}`];
  if (!locked) throw new Error(`${name} is not in package-lock.json`);
  return locked;
}

function isIntact(archive: Uint8Array, integrity: string): boolean {
  const separator = integrity.indexOf("-");
  return createHash(integrity.slice(0, separator)).update(archive).digest("base64") === integrity.slice(separator + 1);
}

async function fetchArchive(name: string): Promise<string> {
  const { resolved, integrity } = lockedPackage(name);
  const path = join(CACHE, `${name.replaceAll("/", "+")}.tgz`);
  if (existsSync(path) && isIntact(readFileSync(path), integrity)) return path;
  const response = await fetch(resolved);
  if (!response.ok) throw new Error(`${resolved} answered ${response.status}`);
  const archive = new Uint8Array(await response.arrayBuffer());
  if (!isIntact(archive, integrity)) throw new Error(`${resolved} does not match package-lock.json`);
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(path, archive);
  return path;
}

function platformOfThisMachine(): string {
  if (!ARCHITECTURES.includes(process.arch)) throw new Error(`The spreadsheet plugin can only be built on ${ARCHITECTURES.join(" or ")}, not on ${process.arch}. IronCalc has no Linux build for it here.`);
  return `linux-${process.arch}-gnu`;
}

async function addNativeEngine(platform: string): Promise<void> {
  const file = nativeFile(platform);
  const archive = await fetchArchive(`@ironcalc/nodejs-${platform}`);
  writeFileSync(join(OUTPUT, "server", file), execFileSync("tar", ["-xzOf", archive, `package/${file}`], { maxBuffer: 100 * 1024 * 1024 }));
}

function packageFolder(module: string): string | null {
  const [, folder] = /^\0?(.*\/node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(module) ?? [];
  return folder ?? null;
}

function licencesOf(folder: string): string {
  const { name, version, license } = JSON.parse(readFileSync(join(folder, "package.json"), "utf8")) as { name: string; version: string; license?: string };
  const texts = readdirSync(folder).filter((file) => LICENCE_FILE.test(file)).sort().map((file) => readFileSync(join(folder, file), "utf8").trim());
  return [`${"=".repeat(80)}\n${name} ${version} (${license ?? "see below"})`, ...texts].join("\n\n");
}

function writeLicences(modules: string[]): void {
  const engine = join(ROOT, "node_modules/@ironcalc/nodejs");
  const fonts = join(ROOT, "node_modules/@fontsource-variable/instrument-sans");
  const folders = new Set([engine, fonts, ...modules.map(packageFolder).filter((folder) => folder !== null)]);
  writeFileSync(join(OUTPUT, "server/LICENSES.txt"), `${[...folders].sort().map(licencesOf).join("\n\n")}\n`);
}

function checkPluginSize(): void {
  const files = readdirSync(OUTPUT, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  const bytes = files.reduce((sum, { parentPath, name }) => sum + statSync(join(parentPath, name)).size, 0);
  if (files.length > MAX_PLUGIN_FILES) throw new Error(`The plugin has ${files.length} files. At most ${MAX_PLUGIN_FILES} are allowed.`);
  if (bytes > MAX_PLUGIN_BYTES) throw new Error(`The plugin takes ${(bytes / 1024 / 1024).toFixed(1)} MB. At most ${MAX_PLUGIN_BYTES / 1024 / 1024} MB are allowed.`);
}

const platform = platformOfThisMachine();
rmSync(OUTPUT, { recursive: true, force: true });
mkdirSync(join(OUTPUT, "server"), { recursive: true });
for (const path of ["plugin.yaml", "skill.md", "README.md", "images"]) cpSync(join(SOURCE, path), join(OUTPUT, path), { recursive: true });
const modules = (await Promise.all([buildView(), buildServer(), addNativeEngine(platform)])).flat().filter((module) => typeof module === "string");
writeLicences(modules);
checkPluginSize();
console.log(`Built the plugin in ${OUTPUT}`);
