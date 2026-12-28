import { existsSync, globSync, statSync } from "node:fs";
import { join } from "node:path";
import type { Document } from "yaml";
import { GLOBAL_FILE, SECRETS_FILE } from "../../shared/configFiles.ts";
import type { ConnectorSettings } from "../../shared/connectors.ts";
import { LIST_OF, type ServerKind } from "../../shared/mcpServers.ts";
import type { ConfigChange, ConfigProblem } from "../../shared/types.ts";
import { UserError } from "../errors.ts";
import { commitValidEdits } from "./commitEdits.ts";
import { writeConnector } from "./connectors.ts";
import { type AgentFile, type LoadedConfig, loadConfig, pluginFolderPath, type SkillFile } from "./load.ts";
import {
  changeAgentFiles,
  changeGlobalFile,
  createAgentFiles,
  type FileChanges,
  readAgentFile,
  readText,
  undoneFiles,
} from "./edit.ts";
import { changePluginFiles, removeFolder } from "./editPlugin.ts";
import { editYaml, removeKeys, setListed } from "./editYaml.ts";
import type { HashCache, PluginConfig } from "./plugin.ts";
import { diskFolder, type PluginFiles, readPluginFiles, firstEntries } from "./pluginFolder.ts";
import { isRuleOf } from "./serverRules.ts";
import { openConfigRepository } from "./repository.ts";
import { scaffoldDataDirectory } from "./scaffold.ts";
import type { AgentConfig, GlobalConfig } from "./schema.ts";

export type ConfigStore = {
  readonly global: GlobalConfig;
  readonly agents: ReadonlyMap<string, AgentConfig>;
  readonly plugins: ReadonlyMap<string, PluginConfig>;
  readonly problems: ConfigProblem[];
  onChange(listener: () => void | Promise<void>): void;
  reload(): Promise<void>;
  readGlobalFile(): string;
  editGlobalFile(change: (current: string) => string, author?: string): Promise<void>;
  createAgent(agentId: string, files: FileChanges, author?: string): Promise<void>;
  removeAgent(agentId: string): Promise<void>;
  readFile(agentId: string, file: AgentFile): string;
  editFile(agentId: string, file: AgentFile, change: (current: string) => string, author: string): Promise<void>;
  removeSkill(agentId: string, file: SkillFile, author: string): Promise<void>;
  history(agentId: string): Promise<ConfigChange[]>;
  difference(agentId: string, commit: string): Promise<string>;
  undo(agentId: string, commit: string): Promise<void>;
  changePlugin(id: string, change: (current: PluginFiles | undefined) => PluginFiles, message: string): Promise<void>;
  setConnector(id: string, settings: ConnectorSettings): Promise<void>;
  removeServer(kind: ServerKind, id: string): Promise<void>;
  setServerEnabled(kind: ServerKind, id: string, enabled: boolean): Promise<void>;
  setAgentServer(agentId: string, kind: ServerKind, id: string, enabled: boolean): Promise<void>;
  close(): Promise<void>;
};

const CHECK_INTERVAL_MS = 1_000;

const MAX_WATCHED_FILES = 5_000;

function pluginStamps(directory: string): string[] {
  try {
    return firstEntries(join(directory, "plugins"), MAX_WATCHED_FILES)
      .map(({ path, stamp }) => `${path}:${stamp}`)
      .sort();
  } catch {
    return [];
  }
}

function fingerprint(directory: string): string {
  const paths = globSync([GLOBAL_FILE, SECRETS_FILE, "agents/*/*", "agents/*/skills/*.md"], { cwd: directory }).sort();
  const texts = paths.map((path) => {
    const stats = statSync(join(directory, path), { throwIfNoEntry: false });
    return `${path}:${stats?.mtimeMs}:${stats?.size}`;
  });
  return [...texts, ...pluginStamps(directory)].join("\n");
}

export async function openConfigStore(directory: string): Promise<ConfigStore> {
  scaffoldDataDirectory(directory);
  const repository = await openConfigRepository(directory);
  const hashes: HashCache = new Map();
  const load = (previous?: LoadedConfig) => loadConfig(directory, repository, previous, hashes);
  let seen = fingerprint(directory);
  let loaded = await load();
  await commitValidEdits(directory, repository, loaded);
  const listeners: (() => void | Promise<void>)[] = [];

  const reloadNow = async () => {
    loaded = await load(loaded);
    await commitValidEdits(directory, repository, loaded);
    for (const listener of listeners) await listener();
  };

  let queue: Promise<void> = Promise.resolve();
  const inOrder = (work: () => Promise<void>): Promise<void> => {
    const result = queue.then(work);
    queue = result.catch(() => undefined);
    return result;
  };
  const reload = () =>
    inOrder(reloadNow).catch((error) => {
      loaded.problems.push({ path: "configuration", message: String(error) });
    });

  const change = (write: () => Promise<string[]>, author: string, message: string) =>
    inOrder(async () => {
      loaded = await load(loaded);
      await commitValidEdits(directory, repository, loaded);
      const paths = await write();
      await repository.commit(paths, author, message);
      seen = fingerprint(directory);
      await reloadNow();
    });

  const changeAgent = (agentId: string, files: () => Promise<FileChanges>, author: string, message: string) =>
    change(
      async () => changeAgentFiles(directory, agentId, await files(), loaded.global.limits.memory_characters),
      author,
      message,
    );
  const readGlobalFile = () => readText(join(directory, GLOBAL_FILE));

  const changeSettings = (agentId: string, edit: (document: Document) => void) => {
    const edited = editYaml("agent.yaml", edit)(readAgentFile(directory, agentId, "agent.yaml"));
    return changeAgentFiles(
      directory,
      agentId,
      new Map([["agent.yaml", edited]]),
      loaded.global.limits.memory_characters,
    );
  };

  const removeFromAgent = (agentId: string, kind: ServerKind, id: string) =>
    changeSettings(agentId, (document) => {
      setListed(document, LIST_OF[kind], id, false);
      removeKeys(document, "permissions", (rule) => isRuleOf(id, rule));
    });

  const changeGlobal = (edit: (document: Document) => void) =>
    changeGlobalFile(directory, editYaml(GLOBAL_FILE, edit)(readGlobalFile()));

  const changePlugin = (id: string, edit: (current: PluginFiles | undefined) => PluginFiles, message: string) =>
    change(
      async () => {
        if (loaded.global.connectors[id])
          throw new UserError(
            `A connector already has the id ${id}. Remove it first, or use another id for the plugin.`,
          );
        const folder = join(directory, pluginFolderPath(id));
        const current =
          loaded.plugins.has(id) && !loaded.problems.some(({ path }) => path === pluginFolderPath(id))
            ? await readPluginFiles(diskFolder(folder))
            : undefined;
        return changePluginFiles(directory, id, edit(current));
      },
      "user",
      message,
    );

  const setEnabled = (kind: ServerKind, id: string, enabled: boolean) =>
    changeGlobal((document) => {
      if (kind === "plugin") return setListed(document, "disabled_plugins", id, !enabled);
      if (enabled) document.deleteIn(["connectors", id, "enabled"]);
      else document.setIn(["connectors", id, "enabled"], false);
    });

  const requireServer = (kind: ServerKind, id: string) => {
    const exists =
      kind === "connector"
        ? loaded.global.connectors[id] !== undefined
        : existsSync(join(directory, pluginFolderPath(id)));
    if (!exists)
      throw new UserError(kind === "connector" ? `There is no connector ${id}` : `The plugin ${id} is not installed`);
  };

  const removeFromGlobal = async (kind: ServerKind, id: string): Promise<string[]> => {
    if (kind === "connector")
      return changeGlobal((document) => removeKeys(document, "connectors", (name) => name === id));
    return loaded.global.disabled_plugins.includes(id) ? setEnabled(kind, id, true) : [];
  };

  const removeServer = async (kind: ServerKind, id: string): Promise<string[]> => {
    requireServer(kind, id);
    const users = [...loaded.agents.values()].filter(
      (agent) => agent[LIST_OF[kind]].includes(id) || Object.keys(agent.permissions).some((rule) => isRuleOf(id, rule)),
    );
    const files = [
      ...users.map(({ id: agentId }) => `agents/${agentId}`),
      ...(kind === "connector" || loaded.global.disabled_plugins.includes(id) ? [GLOBAL_FILE] : []),
    ];
    const invalid = loaded.problems.find(({ path }) => files.includes(path));
    if (invalid) throw new UserError(`Correct ${invalid.path} first. ${invalid.message}`);
    const changed: string[] = [];
    for (const agent of users) changed.push(...(await removeFromAgent(agent.id, kind, id)));
    changed.push(...(await removeFromGlobal(kind, id)));
    return kind === "plugin" ? [...changed, ...removeFolder(directory, pluginFolderPath(id))] : changed;
  };

  const setConnector = (id: string, settings: ConnectorSettings) => {
    const existing = loaded.global.connectors[id];
    return changeGlobal((document) =>
      writeConnector(document, id, { ...settings, enabled: existing?.enabled ?? true }),
    );
  };

  const checkForEdits = () => {
    const current = fingerprint(directory);
    if (current === seen) return;
    seen = current;
    void reload();
  };
  const timer = setInterval(checkForEdits, CHECK_INTERVAL_MS).unref();

  return {
    get global() {
      return loaded.global;
    },
    get agents() {
      return loaded.agents;
    },
    get plugins() {
      return loaded.plugins;
    },
    get problems() {
      return loaded.problems;
    },
    onChange: (listener) => void listeners.push(listener),
    reload,
    readGlobalFile,
    editGlobalFile: (edit, author = "user") =>
      change(async () => changeGlobalFile(directory, edit(readGlobalFile())), author, `Edit ${GLOBAL_FILE}`),
    createAgent: (agentId, files, author = "user") =>
      change(
        () => createAgentFiles(directory, agentId, files, loaded.global.limits.memory_characters),
        author,
        `Create ${agentId}`,
      ),
    removeAgent: (agentId) =>
      change(async () => removeFolder(directory, `agents/${agentId}`), "user", `Delete ${agentId}`),
    readFile: (agentId, file) => readAgentFile(directory, agentId, file),
    editFile: (agentId, file, edit, author) =>
      changeAgent(
        agentId,
        async () => new Map([[file, edit(readAgentFile(directory, agentId, file))]]),
        author,
        `Edit ${file} of ${agentId}`,
      ),
    removeSkill: (agentId, file, author) =>
      changeAgent(
        agentId,
        async () => {
          if (!existsSync(join(directory, "agents", agentId, file))) throw new UserError("This skill does not exist");
          return new Map([[file, null]]);
        },
        author,
        `Delete ${file} of ${agentId}`,
      ),
    history: (agentId) => repository.history(`agents/${agentId}`),
    difference: (agentId, commit) => repository.difference(commit, `agents/${agentId}`),
    undo: (agentId, commit) =>
      changeAgent(
        agentId,
        async () => undoneFiles(directory, agentId, await repository.versions(commit, `agents/${agentId}`)),
        "user",
        `Undo ${commit.slice(0, 8)} for ${agentId}`,
      ),
    changePlugin,
    setConnector: (id, settings) => change(() => setConnector(id, settings), "user", `Set the connector ${id}`),
    removeServer: (kind, id) => change(() => removeServer(kind, id), "user", `Remove the ${kind} ${id}`),
    setServerEnabled: (kind, id, enabled) =>
      change(() => setEnabled(kind, id, enabled), "user", `Turn the ${kind} ${id} ${enabled ? "on" : "off"}`),
    setAgentServer: (agentId, kind, id, enabled) =>
      change(
        () => changeSettings(agentId, (document) => setListed(document, LIST_OF[kind], id, enabled)),
        "user",
        `Turn the ${kind} ${id} ${enabled ? "on" : "off"} for ${agentId}`,
      ),
    close() {
      clearInterval(timer);
      return queue;
    },
  };
}
