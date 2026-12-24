import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Plugin } from "vite";
import type { PluginBuild } from "../../scripts/pluginBuild.ts";

type LockedPackage = { resolved: string; integrity: string };

const ROOT = resolve(import.meta.dirname, "../..");
const CACHE = join(ROOT, "node_modules/.cache/plugins");
const ARCHITECTURES = ["arm64", "x64"];

const nativeFile = (platform: string) => `nodejs.${platform}.node`;

const nativeEngine: Plugin = {
  name: "native-engine",
  enforce: "pre",
  resolveId: (id) => (id === "@ironcalc/nodejs" ? "\0native-engine" : null),
  load: (id) =>
    id !== "\0native-engine"
      ? null
      : [
          'import { createRequire } from "node:module";',
          'import { existsSync } from "node:fs";',
          "const file = `nodejs.linux-${process.arch}-gnu.node`;",
          'if (!existsSync(new URL(file, import.meta.url))) throw new Error(`This plugin was built for another processor: ${file} is missing. Run "npm run build:plugins" on this machine and update the plugin.`);',
          "const engine = createRequire(import.meta.url)(`./${file}`);",
          "export const { UserModel, columnNameFromNumber, columnNumberFromName, getSupportedLocales } = engine;",
        ].join("\n"),
};

function replaceOnce(code: string, wanted: string, replacement: string): string {
  if (code.split(wanted).length !== 2)
    throw new Error(`IronCalc changed: expected exactly one "${wanted}". Check plugins/spreadsheet/build.ts.`);
  return code.split(wanted).join(replacement);
}

const embeddableGrid: Plugin = {
  name: "embeddable-grid",
  enforce: "pre",
  transform(code, id) {
    if (id.endsWith("@ironcalc/workbook/dist/ironcalc.js"))
      return replaceOnce(code, "workbookState: new Jo()", "workbookState: T(() => new Jo())[0]");
    if (id.endsWith("@ironcalc/wasm/wasm.js"))
      return replaceOnce(code, "new URL('wasm_bg.wasm', import.meta.url)", "undefined");
    return null;
  },
};

function lockedPackage(name: string): LockedPackage {
  const lock = JSON.parse(readFileSync(join(ROOT, "package-lock.json"), "utf8")) as {
    packages: Record<string, LockedPackage>;
  };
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
  if (!ARCHITECTURES.includes(process.arch))
    throw new Error(
      `The spreadsheet plugin can only be built on ${ARCHITECTURES.join(" or ")}, not on ${process.arch}. IronCalc has no Linux build for it here.`,
    );
  return `linux-${process.arch}-gnu`;
}

async function addNativeEngine(output: string): Promise<void> {
  const platform = platformOfThisMachine();
  const file = nativeFile(platform);
  const archive = await fetchArchive(`@ironcalc/nodejs-${platform}`);
  writeFileSync(
    join(output, "server", file),
    execFileSync("tar", ["-xzOf", archive, `package/${file}`], { maxBuffer: 100 * 1024 * 1024 }),
  );
}

export default {
  viewPlugins: [embeddableGrid],
  serverPlugins: [nativeEngine],
  addFiles: addNativeEngine,
  licensedPackages: ["@ironcalc/nodejs"],
} satisfies PluginBuild;
