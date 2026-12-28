import { realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import type { ConfigProblem } from "../shared/types.ts";
import { APP_NAME } from "../shared/app.ts";
import { SERVER_PROBLEM } from "../shared/configFiles.ts";
import { type BrowserSessions, createBrowserSessions } from "./browser/sessions.ts";
import { addMissingMessageTimes } from "./bookmarks.ts";
import { measureComputers } from "./computerDisk.ts";
import { type ConfigStore, openConfigStore } from "./config/store.ts";
import { openSecrets, type Secrets } from "./config/secrets.ts";
import { AGENT_IMAGE, BROWSER_IMAGE, COMPUTER_IMAGE, imageProblem } from "./containers/docker.ts";
import { type Containers, openContainers } from "./containers/open.ts";
import { createDesktopSessions, type DesktopSessions } from "./desktop/sessions.ts";
import { type BundledPlugins, openBundledPlugins } from "./plugins/bundled.ts";
import { createMcpConnections, type McpConnections } from "./mcp/connections.ts";
import { openPluginDrafts, type PluginDrafts } from "./plugins/drafts.ts";
import { authorize } from "./permissions/authorize.ts";
import { openRuntime, type RuntimeOptions } from "./runtime/open.ts";
import type { Runtime, RuntimeHost } from "./runtime/types.ts";
import { indexMessages, indexMissingMessages } from "./search.ts";
import { openStore, type Store } from "./store/index.ts";
import { afterRound } from "./threads/afterRound.ts";
import { ensureChat } from "./threads/create.ts";
import { createLocks, type Locks } from "./locks.ts";
import { createTerminalSessions, type TerminalSessions } from "./terminal/sessions.ts";
import { renderPrompt } from "./threads/prompt.ts";
import { recoverThreads } from "./threads/recover.ts";
import { runDueRoutines } from "./threads/routines.ts";
import { settleThread } from "./threads/settle.ts";
import { conversationSetup, findAgent } from "./threads/lookup.ts";
import { watchExpiry } from "./threads/quickChats.ts";
import { installQuickChatTools, installToolsets } from "./threads/toolsets.ts";
import { wakeAgents } from "./threads/wake.ts";
import { startWaitingThreads } from "./threads/start.ts";

type ImageNeeds = { agent: boolean; browser: boolean; computer: boolean };

export type App = {
  config: ConfigStore;
  secrets: Secrets;
  store: Store;
  runtime: Runtime;
  containers: Containers;
  servers: McpConnections;
  drafts: PluginDrafts;
  bundledPlugins: BundledPlugins;
  browsers: BrowserSessions;
  desktops: DesktopSessions;
  terminals: TerminalSessions;
  lock: Locks;
  workspaceChanges: Map<string, number>;
  fullComputers: Set<string>;
  now(): number;
  changed(): void;
  onChange(listener: () => void): () => void;
  reportError(message: string): void;
  errors(): ConfigProblem[];
  clearErrors(): void;
  containerProblem(needs: ImageNeeds): string | undefined;
  closing(): boolean;
  checkSchedule(): Promise<void>;
  close(): Promise<void>;
};

export type AppOptions = { dataDirectory: string; now?: () => number; bundledPluginsDirectory?: string } & Pick<
  RuntimeOptions,
  "extraProviders"
>;

const SERVER_START_LIMIT_MS = 15_000;
const SCHEDULE_CHECK_MS = 10_000;
const DISK_CHECK_MS = 60 * 60 * 1_000;
const KEPT_ERRORS = 20;

function createHost(app: App): RuntimeHost {
  return {
    renderPrompt: (conversationId) => renderPrompt(app, conversationId),
    authorize: (call, answer) => authorize(app, call, answer),
    afterRound: (conversationId, interrupted) => afterRound(app, conversationId, interrupted),
    runEnded(conversationId) {
      const thread = app.store.threads.byConversation(conversationId);
      if (!thread || app.closing()) return;
      settleThread(app, thread.id).catch((error) => app.reportError(String(error)));
      void indexMessages(app, thread.id);
    },
    reportError: app.reportError,
  };
}

async function applyConfiguration(app: App) {
  app.runtime.configureProviders(app.config.global);
  app.servers.sync();
  const withComputer = [...app.config.agents.values()].filter(({ computer }) => computer);
  app.containers
    .setComputers(new Map(withComputer.map(({ id }) => [id, app.config.global.limits.container])))
    .catch((error) => app.reportError(`A computer could not be changed: ${error}`));
  app.browsers.endUnwanted().catch((error) => app.reportError(`A browser could not be ended: ${error}`));
  app.terminals.endUnwanted().catch((error) => app.reportError(`A terminal could not be ended: ${error}`));
  installQuickChatTools(app);
  for (const agent of app.config.agents.values()) {
    installToolsets(app, agent);
    ensureChat(app, agent.id);
  }
  for (const thread of app.store.threads.unfinished()) {
    if (thread.conversationId === null || !findAgent(app, thread)) continue;
    await app.runtime.configureConversation(thread.conversationId, conversationSetup(app, thread));
  }
  app.changed();
}

function createChangeFeed() {
  const listeners = new Set<() => void>();
  return {
    changed: () => listeners.forEach((listener) => listener()),
    onChange(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

function createErrorLog(now: () => number, changed: () => void) {
  let errors: ConfigProblem[] = [];
  return {
    errors: () => errors,
    clearErrors() {
      errors = [];
      changed();
    },
    reportError(message: string) {
      console.error(message);
      errors = [
        ...errors.filter((error) => error.message !== message),
        { path: SERVER_PROBLEM, message, at: now() },
      ].slice(-KEPT_ERRORS);
      changed();
    },
  };
}

function checkImages(changed: () => void): App["containerProblem"] {
  const problems: Partial<Record<keyof ImageNeeds, string>> = {};
  void Promise.all([imageProblem(AGENT_IMAGE), imageProblem(BROWSER_IMAGE), imageProblem(COMPUTER_IMAGE)]).then(
    ([agent, browser, computer]) => {
      Object.assign(problems, { agent, browser, computer });
      changed();
    },
  );
  return (needs) =>
    (["agent", "browser", "computer"] as const)
      .filter((image) => needs[image])
      .map((image) => problems[image])
      .find(Boolean);
}

function startTimers(app: App): () => void {
  const schedule = setInterval(
    () => app.checkSchedule().catch((error) => app.reportError(`The schedule check failed: ${error}`)),
    SCHEDULE_CHECK_MS,
  );
  const disk = setInterval(
    () => measureComputers(app).catch((error) => app.reportError(`The disk check failed: ${error}`)),
    DISK_CHECK_MS,
  );
  return () => {
    clearInterval(schedule);
    clearInterval(disk);
  };
}

export async function openApp({
  dataDirectory,
  now = Date.now,
  extraProviders,
  bundledPluginsDirectory,
}: AppOptions): Promise<App> {
  const config = await openConfigStore(resolve(dataDirectory));
  const directory = realpathSync(resolve(dataDirectory));
  const stateDirectory = join(directory, "state");
  const secrets = openSecrets(directory);
  const feed = createChangeFeed();
  const errorLog = createErrorLog(now, feed.changed);
  let closing = false;

  const parts = {
    ...feed,
    ...errorLog,
    config,
    secrets,
    now,
    store: openStore(join(stateDirectory, `${APP_NAME}.sqlite`)),
    containers: openContainers(directory, errorLog.reportError),
    lock: createLocks(),
    workspaceChanges: new Map<string, number>(),
    fullComputers: new Set<string>(),
    containerProblem: checkImages(feed.changed),
    closing: () => closing,
  };
  const app = parts as unknown as App;
  app.browsers = createBrowserSessions(app);
  app.desktops = createDesktopSessions(app);
  app.terminals = createTerminalSessions(app);
  app.servers = createMcpConnections(
    app,
    join(stateDirectory, "mcp-sign-ins.json"),
    (agentIds) => {
      const agents = agentIds.flatMap((agentId) => config.agents.get(agentId) ?? []);
      if (!closing) for (const agent of agents) installToolsets(app, agent);
      app.changed();
    },
    (pluginId, event) => {
      if (!closing) wakeAgents(app, pluginId, event);
    },
  );
  app.drafts = await openPluginDrafts(app, stateDirectory);
  app.bundledPlugins = openBundledPlugins(app, bundledPluginsDirectory);
  app.runtime = await openRuntime({
    stateDirectory,
    secrets,
    host: createHost(app),
    onSignInChange: app.changed,
    extraProviders,
  });
  const noticeExpiry = watchExpiry(app);
  app.checkSchedule = async () => {
    noticeExpiry();
    runDueRoutines(app);
    await startWaitingThreads(app);
  };
  let stopTimers = () => {};
  app.close = async () => {
    closing = true;
    stopTimers();
    await config.close();
    app.desktops.close();
    app.terminals.close();
    await app.runtime.close();
    await Promise.all([app.servers.close(), app.drafts.close()]);
    await app.containers.close();
    app.store.close();
  };

  await applyConfiguration(app);
  await addMissingMessageTimes(app).catch((error) => app.reportError(`Bookmark times could not be added: ${error}`));
  config.onChange(() => applyConfiguration(app));
  await Promise.race([app.servers.ready(), sleep(SERVER_START_LIMIT_MS, undefined, { ref: false })]);
  await recoverThreads(app);
  await app.checkSchedule();
  stopTimers = startTimers(app);
  void indexMissingMessages(app);
  return app;
}
