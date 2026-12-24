import { existsSync } from "node:fs";
import { join } from "node:path";
import { isSkillFile, type LoadedConfig, pluginFolderPath } from "./load.ts";
import type { ConfigRepository } from "./repository.ts";

function isFinishedAgentEdit({ agents, problems }: LoadedConfig, path: string): boolean {
  const [, agentId, file = ""] = /^agents\/([^/]+)\/(.+)$/.exec(path) ?? [];
  if (agentId === undefined || problems.some((problem) => problem.path === `agents/${agentId}`)) return false;
  return !agents.has(agentId) || isSkillFile(file);
}

function isFinishedPluginEdit(directory: string, { plugins, problems }: LoadedConfig, path: string): boolean {
  const [, id] = /^plugins\/([^/]+)\/./.exec(path) ?? [];
  if (id === undefined) return false;
  const folder = pluginFolderPath(id);
  if (!existsSync(join(directory, folder))) return true;
  return plugins.has(id) && !problems.some((problem) => problem.path === folder);
}

export async function commitValidEdits(directory: string, repository: ConfigRepository, loaded: LoadedConfig) {
  const finished = (await repository.changedPaths()).filter(
    (path) => isFinishedAgentEdit(loaded, path) || isFinishedPluginEdit(directory, loaded, path),
  );
  await repository.commit([...loaded.validPaths, ...finished], "user", "Edit configuration files");
}
