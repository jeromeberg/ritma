import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { UserError } from "../errors.ts";
import { GLOBAL_FILE } from "../../shared/configFiles.ts";
import {
  type AgentFile,
  describeError,
  diskSource,
  type FileSource,
  isAgentFile,
  isSkillFile,
  parseGlobal,
  pluginFolderPath,
  readAgent,
} from "./load.ts";
import type { FileVersions } from "./repository.ts";
import { writeWhole } from "./writeWhole.ts";

export type FileChanges = Map<AgentFile, string | null>;

export function readText(path: string): string {
  return existsSync(path) ? readFileSync(path, "utf8") : "";
}

export function readAgentFile(directory: string, agentId: string, file: AgentFile): string {
  return readText(join(directory, "agents", agentId, file));
}

function checkConnectorIds(directory: string, ids: string[]) {
  const taken = ids.find((id) => existsSync(join(directory, pluginFolderPath(id))));
  if (taken) throw new Error(`A plugin already has the id ${taken}. Use another id for the connector.`);
}

export async function changeGlobalFile(
  directory: string,
  text: string,
  replacedPlugins: string[] = [],
): Promise<string[]> {
  try {
    const { connectors } = parseGlobal(text);
    checkConnectorIds(
      directory,
      Object.keys(connectors).filter((id) => !replacedPlugins.includes(id)),
    );
  } catch (error) {
    throw new UserError(`Nothing was changed. ${describeError(error)}`);
  }
  writeWhole(join(directory, GLOBAL_FILE), text);
  return [GLOBAL_FILE];
}

function withChanges(disk: FileSource, changes: Map<string, string | null>): FileSource {
  return {
    read: async (path) => (changes.has(path) ? (changes.get(path) ?? undefined) : disk.read(path)),
    async list(directory) {
      const paths = new Set([
        ...(await disk.list(directory)),
        ...[...changes.keys()].filter((path) => dirname(path) === directory),
      ]);
      return [...paths].filter((path) => changes.get(path) !== null);
    },
  };
}

function applyChange(path: string, text: string | null) {
  if (text === null) return rmSync(path, { force: true });
  mkdirSync(dirname(path), { recursive: true });
  writeWhole(path, text);
}

export async function changeAgentFiles(
  directory: string,
  agentId: string,
  files: FileChanges,
  memoryLimit: number,
): Promise<string[]> {
  const pathOf = (file: AgentFile) => `agents/${agentId}/${file}`;
  const changed = new Map([...files].map(([file, text]) => [pathOf(file), text]));
  try {
    await readAgent(agentId, withChanges(diskSource(directory), changed), memoryLimit);
  } catch (error) {
    throw new UserError(`Nothing was changed. ${describeError(error)}`);
  }
  for (const [path, text] of changed) applyChange(join(directory, path), text);
  return [...changed.keys()];
}

export async function createAgentFiles(
  directory: string,
  agentId: string,
  files: FileChanges,
  memoryLimit: number,
): Promise<string[]> {
  if (existsSync(join(directory, "agents", agentId)))
    throw new UserError(`The directory agents/${agentId} already exists`);
  return changeAgentFiles(directory, agentId, files, memoryLimit);
}

function mergeUndo(current: string, { before = "", after = "" }: FileVersions): Promise<string> {
  const directory = mkdtempSync(join(tmpdir(), "undo-"));
  const paths = Object.entries({ current, after, before }).map(([name, text]) => {
    writeFileSync(join(directory, name), text);
    return join(directory, name);
  });
  return new Promise<string>((resolve, reject) => {
    execFile("git", ["merge-file", "-p", ...paths], (error, stdout) => {
      if (error) reject(new UserError("Later changes touch the same lines. Undo those first, or edit the file."));
      else resolve(stdout);
    });
  }).finally(() => rmSync(directory, { recursive: true, force: true }));
}

async function undoFile(file: AgentFile, current: string, versions: FileVersions): Promise<string | null> {
  const undone = await mergeUndo(current, versions);
  return isSkillFile(file) && versions.before === undefined && undone === "" ? null : undone;
}

export async function undoneFiles(
  directory: string,
  agentId: string,
  versions: Map<string, FileVersions>,
): Promise<FileChanges> {
  const prefix = `agents/${agentId}/`;
  const files = [...versions].flatMap(([path, version]) => {
    const file = path.startsWith(prefix) ? path.slice(prefix.length) : "";
    return isAgentFile(file) ? [{ file, version }] : [];
  });
  if (files.length === 0) throw new UserError("This change does not belong to this agent");
  const undone = files.map(
    async ({ file, version }) =>
      [file, await undoFile(file, readAgentFile(directory, agentId, file), version)] as const,
  );
  return new Map(await Promise.all(undone));
}
