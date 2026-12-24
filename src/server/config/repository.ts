import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import type { ConfigChange } from "../../shared/types.ts";
import type { FileSource } from "./load.ts";
import type { FolderEntry, PluginFolder } from "./pluginFolder.ts";

const HISTORY_LENGTH = 200;
const run = promisify(execFile);
const MAX_OUTPUT_BYTES = 64 * 1024 * 1024;
const SETTINGS = [
  "--literal-pathspecs",
  "-c",
  "commit.gpgsign=false",
  "-c",
  "core.hooksPath=/dev/null",
  "-c",
  "core.quotepath=off",
  "-c",
  "core.excludesFile=/dev/null",
  "-c",
  "core.attributesFile=/dev/null",
  "-c",
  "core.autocrlf=false",
];

export type FileVersions = { before: string | undefined; after: string | undefined };

export type ConfigRepository = {
  commit(paths: string[], author: string, message: string): Promise<boolean>;
  readonly committed: FileSource;
  committedFolder(path: string): PluginFolder;
  changedPaths(): Promise<string[]>;
  history(directory: string): Promise<ConfigChange[]>;
  difference(commit: string, directory: string): Promise<string>;
  versions(commit: string, directory: string): Promise<Map<string, FileVersions>>;
};

async function git(directory: string, args: string[]): Promise<string> {
  const { stdout } = await run("git", [...SETTINGS, ...args], { cwd: directory, maxBuffer: MAX_OUTPUT_BYTES });
  return stdout;
}

function identity(author: string): string[] {
  return ["-c", `user.name=${author}`, "-c", `user.email=${author.replace(":", ".")}@localhost`];
}

async function listHistory(directory: string, path: string): Promise<ConfigChange[]> {
  const log = await git(directory, [
    "log",
    `--max-count=${HISTORY_LENGTH}`,
    "--format=%H%x1f%an%x1f%at%x1f%s",
    "--",
    path,
  ]);
  return log
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [commit = "", author = "", seconds = "", message = ""] = line.split("\x1f");
      return { commit, author, at: Number(seconds) * 1000, message };
    });
}

async function listVersions(directory: string, commit: string, path: string): Promise<Map<string, FileVersions>> {
  const show = (reference: string) => git(directory, ["show", reference]).catch(() => undefined);
  const names = await git(directory, [
    "diff-tree",
    "--root",
    "-r",
    "--no-commit-id",
    "--name-only",
    "-z",
    commit,
    "--",
    path,
  ]);
  const entries = names
    .split("\0")
    .filter(Boolean)
    .map(
      async (name) =>
        [name, { before: await show(`${commit}^:${name}`), after: await show(`${commit}:${name}`) }] as const,
    );
  return new Map(await Promise.all(entries));
}

async function listChangedPaths(directory: string): Promise<string[]> {
  const status = await git(directory, ["status", "--porcelain", "-z", "--untracked-files=all", "--no-renames"]);
  return status
    .split("\0")
    .filter(Boolean)
    .map((line) => line.slice(3));
}

async function commitPaths(directory: string, paths: string[], author: string, message: string): Promise<boolean> {
  const changed = new Set(await listChangedPaths(directory));
  const selected = paths.filter((path) => changed.has(path));
  if (selected.length === 0) return false;
  await git(directory, ["add", "--all", "--", ...selected]);
  await git(directory, [...identity(author), "commit", "--quiet", "-m", message, "--", ...selected]);
  return true;
}

function committedSource(directory: string): FileSource {
  return {
    read: (path) => git(directory, ["show", `HEAD:${path}`]).catch(() => undefined),
    list: async (path) =>
      (await git(directory, ["ls-tree", "-z", "--name-only", "HEAD", `${path}/`]).catch(() => ""))
        .split("\0")
        .filter(Boolean),
  };
}

async function listCommitted(directory: string, folder: string): Promise<FolderEntry[]> {
  const listing = await git(directory, ["ls-tree", "-r", "-l", "-z", "HEAD", `${folder}/`]);
  return listing
    .split("\0")
    .filter(Boolean)
    .map((line) => {
      const [, mode = "", stamp = "", size, path = ""] = /^(\d+) \w+ (\w+) +(\d+|-)\t([^]*)$/.exec(line) ?? [];
      return { path: path.slice(folder.length + 1), size: Number(size), stamp, isFile: mode.startsWith("100") };
    });
}

function committedFolder(directory: string, folder: string): PluginFolder {
  return {
    list: () => listCommitted(directory, folder),
    async read(path) {
      const { stdout } = await run("git", [...SETTINGS, "cat-file", "blob", `HEAD:${folder}/${path}`], {
        cwd: directory,
        encoding: "buffer",
        maxBuffer: MAX_OUTPUT_BYTES,
      });
      return stdout;
    },
  };
}

export async function openConfigRepository(directory: string): Promise<ConfigRepository> {
  if (!existsSync(join(directory, ".git"))) await git(directory, ["init", "--quiet", "--initial-branch=main"]);
  return {
    commit: (paths, author, message) => commitPaths(directory, paths, author, message),
    committed: committedSource(directory),
    committedFolder: (path) => committedFolder(directory, path),
    changedPaths: () => listChangedPaths(directory),
    history: (path) => listHistory(directory, path),
    difference: (commit, path) =>
      git(directory, ["show", "--format=", "--no-color", "--no-ext-diff", commit, "--", path]),
    versions: (commit, path) => listVersions(directory, commit, path),
  };
}
