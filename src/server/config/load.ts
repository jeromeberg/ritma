import { type Dirent, existsSync, globSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { z } from "zod";
import { GLOBAL_FILE } from "../../shared/configFiles.ts";
import type { ConfigProblem } from "../../shared/types.ts";
import { errorText } from "../../shared/errorText.ts";
import { type HashCache, type PluginConfig, readPlugin } from "./plugin.ts";
import { serverIdentifier } from "./names.ts";
import { diskFolder } from "./pluginFolder.ts";
import type { ConfigRepository } from "./repository.ts";
import {
  type AgentConfig,
  agentIdentifier,
  agentSchema,
  configSchema,
  type GlobalConfig,
  routinesSchema,
  type Skill,
} from "./schema.ts";
import { parseSkill } from "./skill.ts";

export type LoadedConfig = {
  global: GlobalConfig;
  agents: Map<string, AgentConfig>;
  plugins: Map<string, PluginConfig>;
  problems: ConfigProblem[];
  validPaths: string[];
};

export type FileSource = {
  read(path: string): Promise<string | undefined>;
  list(directory: string): Promise<string[]>;
};

export const AGENT_FILES = ["agent.yaml", "prompt.md", "memory.md", "routines.yaml"] as const;
export type SkillFile = `skills/${string}.md`;
export type AgentFile = (typeof AGENT_FILES)[number] | SkillFile;

export const skillFile = (skill: string): SkillFile => `skills/${skill}.md`;
export const isSkillFile = (file: string): file is SkillFile => /^skills\/[^/]+\.md$/.test(file);
export const isAgentFile = (file: string): file is AgentFile =>
  isSkillFile(file) || (AGENT_FILES as readonly string[]).includes(file);

export const describeError = (error: unknown): string =>
  error instanceof z.ZodError ? z.prettifyError(error) : errorText(error);

function parseYaml<T>(schema: z.ZodType<T>, text: string | undefined): T {
  return schema.parse(parse(text ?? "") ?? {});
}

export const parseGlobal = (text: string | undefined): GlobalConfig => parseYaml(configSchema, text);

function listAgentIds(directory: string): string[] {
  const agents = join(directory, "agents");
  if (!existsSync(agents)) return [];
  return readdirSync(agents, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

const skillIdOf = (path: string) => path.slice(path.lastIndexOf("/") + 1, -".md".length);
const hasSkillName = (path: string) => agentIdentifier.safeParse(skillIdOf(path)).success;

async function listSkillFiles(agentId: string, source: FileSource): Promise<string[]> {
  const directory = `agents/${agentId}`;
  return (await source.list(`${directory}/skills`))
    .filter((path) => isSkillFile(path.slice(directory.length + 1)))
    .sort();
}

async function readSkill(path: string, source: FileSource): Promise<[string, Skill]> {
  const id = skillIdOf(path);
  try {
    return [id, parseSkill((await source.read(path)) ?? "")];
  } catch (error) {
    throw new Error(`skills/${id}.md: ${describeError(error)}`);
  }
}

async function readSkills(agentId: string, source: FileSource): Promise<Record<string, Skill>> {
  const paths = (await listSkillFiles(agentId, source)).filter(hasSkillName);
  return Object.fromEntries(await Promise.all(paths.map((path) => readSkill(path, source))));
}

export async function readAgent(id: string, source: FileSource, memoryLimit: number): Promise<AgentConfig> {
  const [settings, prompt, memory, routines] = await Promise.all(
    AGENT_FILES.map((file) => source.read(`agents/${id}/${file}`)),
  );
  if (settings === undefined) throw new Error("agent.yaml is missing");
  if ((memory ?? "").length > memoryLimit)
    throw new Error(`memory.md has ${memory?.length} characters; the limit is ${memoryLimit}`);
  const texts = { prompt: prompt ?? "", memory: memory ?? "" };
  const skills = await readSkills(id, source);
  return {
    ...parseYaml(agentSchema, settings),
    ...texts,
    id: agentIdentifier.parse(id),
    routines: parseYaml(routinesSchema, routines),
    skills,
  };
}

export function diskSource(directory: string): FileSource {
  return {
    async read(path) {
      const file = join(directory, path);
      return existsSync(file) ? readFileSync(file, "utf8") : undefined;
    },
    list: async (path) => globSync(`${path}/*`, { cwd: directory }),
  };
}

const PLUGINS = "plugins";
export const pluginFolderPath = (id: string) => `${PLUGINS}/${id}`;

function listPluginIds(directory: string): { ids: string[]; problems: ConfigProblem[] } {
  const found = lstatSync(join(directory, PLUGINS), { throwIfNoEntry: false });
  if (!found) return { ids: [], problems: [] };
  if (!found.isDirectory())
    return { ids: [], problems: [{ path: PLUGINS, message: "This must be a folder, not a file or a link." }] };
  const entries = readdirSync(join(directory, PLUGINS), { withFileTypes: true }).filter(
    ({ name }) => name !== ".DS_Store",
  );
  const isPlugin = (entry: Dirent) => entry.isDirectory() && serverIdentifier.safeParse(entry.name).success;
  const refused = entries.filter((entry) => !isPlugin(entry)).map(({ name }) => name);
  return {
    ids: entries
      .filter(isPlugin)
      .map(({ name }) => name)
      .sort(),
    problems: refused.map((name) => ({
      path: `${PLUGINS}/${name}`,
      message:
        "This is ignored. A plugin is a folder named with lowercase letters, digits and single dashes, and not a link.",
    })),
  };
}

const SAME_ID = "A connector already has this id, so this plugin is not used. Rename one of them.";

async function loadPlugins(
  directory: string,
  repository: ConfigRepository,
  connectors: GlobalConfig["connectors"],
  hashes: HashCache,
): Promise<Pick<LoadedConfig, "plugins" | "problems">> {
  const { ids, problems } = listPluginIds(directory);
  const plugins = new Map<string, PluginConfig>();
  for (const id of ids) {
    if (connectors[id]) {
      problems.push({ path: pluginFolderPath(id), message: SAME_ID });
      continue;
    }
    try {
      plugins.set(id, await readPlugin(id, diskFolder(join(directory, pluginFolderPath(id))), hashes));
    } catch (error) {
      problems.push({ path: pluginFolderPath(id), message: describeError(error) });
      const committed = await readPlugin(id, repository.committedFolder(pluginFolderPath(id)), hashes).catch(
        () => undefined,
      );
      if (committed) plugins.set(id, committed);
    }
  }
  return { plugins, problems };
}

async function loadWithFallback<T>(
  load: (source: FileSource) => Promise<T>,
  sources: { disk: FileSource; previous: T | undefined; committed: FileSource },
) {
  try {
    return { value: await load(sources.disk), problem: undefined };
  } catch (error) {
    const value = sources.previous ?? (await load(sources.committed).catch(() => undefined));
    return { value, problem: describeError(error) };
  }
}

export async function loadConfig(
  directory: string,
  repository: ConfigRepository,
  previous: LoadedConfig | undefined,
  hashes: HashCache,
): Promise<LoadedConfig> {
  const disk = diskSource(directory);
  const { committed } = repository;
  const problems: ConfigProblem[] = [];
  const validPaths = [".gitignore"];

  const readGlobal = async (source: FileSource) => parseGlobal(await source.read(GLOBAL_FILE));
  const loadedGlobal = await loadWithFallback(readGlobal, { disk, previous: previous?.global, committed });
  if (loadedGlobal.problem) problems.push({ path: GLOBAL_FILE, message: loadedGlobal.problem });
  else validPaths.push(GLOBAL_FILE);
  const global = loadedGlobal.value ?? configSchema.parse({});

  const agents = new Map<string, AgentConfig>();
  for (const id of listAgentIds(directory)) {
    const load = (source: FileSource) => readAgent(id, source, global.limits.memory_characters);
    const { value, problem } = await loadWithFallback(load, { disk, previous: previous?.agents.get(id), committed });
    if (problem) problems.push({ path: `agents/${id}`, message: problem });
    else validPaths.push(...AGENT_FILES.map((file) => `agents/${id}/${file}`));
    const misnamed = (await listSkillFiles(id, disk)).filter((path) => !hasSkillName(path));
    problems.push(
      ...misnamed.map((path) => ({
        path,
        message: "This skill is ignored. Name the file with lowercase letters, digits and dashes.",
      })),
    );
    if (value) agents.set(id, value);
  }
  const loadedPlugins = await loadPlugins(directory, repository, global.connectors, hashes);
  return {
    global,
    agents,
    plugins: loadedPlugins.plugins,
    problems: [...problems, ...loadedPlugins.problems],
    validPaths,
  };
}
