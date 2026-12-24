import type { PluginDraft, PluginDraftSummary, ViewToolResult } from "../../shared/plugins.ts";
import type { McpTool } from "../../shared/types.ts";
import type { App } from "../app.ts";
import { describeError } from "../config/load.ts";
import { type PluginConfig, readNewPlugin, readPlugin } from "../config/plugin.ts";
import { hashOfFiles, memoryFolder, type PluginFiles, readPluginFiles } from "../config/pluginFolder.ts";
import { UserError } from "../errors.ts";
import { createLocks } from "../locks.ts";
import { differenceBetween } from "./difference.ts";
import { openDraftStore, type StoredDraft } from "./draftStore.ts";
import { inheritanceOf } from "./inheritance.ts";
import { describeAgentTools } from "../mcp/toolList.ts";
import { readmeOf } from "./readme.ts";
import { canStartUnasked, createTrials } from "./trials.ts";
import { callFromView } from "./viewCall.ts";

export type SubmittedDraft = { tools: McpTool[]; problem: string | undefined; note: string };

export type PluginDrafts = {
  submit(id: string, files: PluginFiles, agentId: string): Promise<SubmittedDraft>;
  summaries(): PluginDraftSummary[];
  describe(id: string): Promise<PluginDraft>;
  plugin(id: string): PluginConfig | undefined;
  callFromView(id: string, tool: string, args: Record<string, unknown>, signal: AbortSignal): Promise<ViewToolResult>;
  start(id: string): Promise<McpTool[]>;
  install(id: string, hash: string): Promise<void>;
  discard(id: string): Promise<void>;
  close(): Promise<void>;
};

const NOT_STARTED = "It has no server, so nothing was started.";
const OWN_IMAGE = "It uses its own Docker image, so it was not started. Only the user can try it.";
const NO_TRIAL = "This draft has no server that can be tried";
const FILES = "~files";
const MAX_DRAFTS = 20;
const MAX_DRAFTS_PER_AGENT = 5;

async function checkFiles(id: string, files: PluginFiles) {
  try {
    await readNewPlugin(id, files);
  } catch (error) {
    throw new Error(`The plugin is not valid, so it was not submitted. ${describeError(error)}`);
  }
}

export async function openPluginDrafts(app: App, stateDirectory: string): Promise<PluginDrafts> {
  const store = openDraftStore(stateDirectory);
  const lock = createLocks();
  const trials = createTrials(app);
  const drafts = new Map((await store.load()).map((draft) => [draft.plugin.id, draft]));

  const requireDraft = (id: string): StoredDraft => {
    const draft = drafts.get(id);
    if (!draft) throw new UserError("This draft does not exist any more");
    return draft;
  };

  const summarize = ({ plugin, agentId, submittedAt }: StoredDraft): PluginDraftSummary => ({
    id: plugin.id,
    name: plugin.manifest.name,
    hash: plugin.hash,
    agentId,
    submittedAt,
    isUpdate: app.config.plugins.has(plugin.id),
  });

  const removeDraft = async (id: string) => {
    await lock(FILES, async () => {
      drafts.delete(id);
      store.remove(id);
    });
    app.changed();
    await trials.end(id);
    await app.containers.mcpServers
      .removeUnusedImages((plugin) => app.config.plugins.has(plugin))
      .catch(() => undefined);
  };

  const checkRoom = (id: string, agentId: string) => {
    const others = [...drafts.values()].filter(({ plugin }) => plugin.id !== id);
    const waiting = drafts.get(id);
    if (waiting && waiting.agentId !== agentId)
      throw new Error("Another agent has a draft for this id that waits for the user. Use another id.");
    if (others.filter((draft) => draft.agentId === agentId).length >= MAX_DRAFTS_PER_AGENT)
      throw new Error(
        `You already have ${MAX_DRAFTS_PER_AGENT} drafts that wait for the user. Update one of them, or wait until the user has decided.`,
      );
    if (others.length >= MAX_DRAFTS) throw new Error(`There are already ${MAX_DRAFTS} drafts that wait for the user.`);
  };

  const saveDraft = (id: string, files: PluginFiles, agentId: string) =>
    lock(FILES, async () => {
      checkRoom(id, agentId);
      const draft = await store.save(id, files, { agentId, submittedAt: app.now(), tools: [] });
      drafts.set(id, draft);
      app.changed();
      return draft;
    });

  const takeCopy = (id: string) =>
    lock(FILES, async () => {
      const draft = requireDraft(id);
      const files = await readPluginFiles(draft.plugin.folder);
      return { files, draft: { ...draft, plugin: await readPlugin(id, memoryFolder(files)) } };
    });

  const installedCopy = async (id: string) => {
    const installed = app.config.plugins.get(id);
    const files: PluginFiles = installed ? await readPluginFiles(installed.folder) : new Map();
    return { files, manifest: installed ? (await readPlugin(id, memoryFolder(files))).manifest : null };
  };

  const startOnce = async (plugin: PluginConfig): Promise<SubmittedDraft> => {
    if (!canStartUnasked(plugin))
      return { tools: [], problem: undefined, note: plugin.manifest.server ? OWN_IMAGE : NOT_STARTED };
    const connection = trials.start(plugin)!;
    try {
      await connection.ready;
      const { status, detail } = connection.status();
      const isStarted = status === "connected";
      return {
        tools: describeAgentTools(plugin.id, connection.tools()),
        problem: isStarted ? undefined : detail || status,
        note: "The server started, but offers no tools to agents.",
      };
    } finally {
      await trials.end(plugin.id);
    }
  };

  return {
    submit: (id, files, agentId) =>
      lock(id, async () => {
        if (app.config.global.connectors[id])
          throw new Error(`A connector already has the id ${id}. Use another id for the plugin.`);
        await checkFiles(id, files);
        const draft = await saveDraft(id, files, agentId);
        await trials.end(id);
        const result = await startOnce(draft.plugin);
        drafts.set(id, await store.setTools(id, result.tools));
        app.changed();
        return result;
      }),
    summaries: () => [...drafts.values()].map(summarize),
    async describe(id) {
      const { files, draft } = await takeCopy(id);
      const { plugin, tools } = draft;
      const installed = await installedCopy(id);
      const [difference, inherits, readme] = await Promise.all([
        differenceBetween(installed.files, files),
        inheritanceOf(app, id, plugin.manifest),
        readmeOf(plugin),
      ]);
      return {
        ...summarize(draft),
        manifest: plugin.manifest,
        installed: installed.manifest,
        files: plugin.files,
        tools,
        readme,
        difference,
        inherits,
      };
    },
    plugin: (id) => drafts.get(id)?.plugin,
    async start(id) {
      const { plugin } = requireDraft(id);
      const tools = await trials.use(plugin, async (connection) => {
        const { status, detail } = connection.status();
        if (status !== "connected") throw new UserError(detail || status);
        return describeAgentTools(id, connection.tools());
      });
      if (!tools) throw new UserError(NO_TRIAL);
      return tools;
    },
    async callFromView(id, tool, args, signal) {
      const { plugin } = requireDraft(id);
      const result = await trials.use(plugin, (connection) => callFromView(connection, tool, args, signal));
      if (!result) throw new UserError(NO_TRIAL);
      return result;
    },
    install: (id, hash) =>
      lock(id, async () => {
        const files = await readPluginFiles(requireDraft(id).plugin.folder);
        if (hashOfFiles(files) !== hash)
          throw new UserError("This draft changed since you opened it. Review it again.");
        await app.config.changePlugin(id, () => files, `Install the plugin ${id}`);
        await removeDraft(id);
      }),
    discard: (id) =>
      lock(id, async () => {
        requireDraft(id);
        await removeDraft(id);
      }),
    close: trials.close,
  };
}
