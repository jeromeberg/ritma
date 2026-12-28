import type { LocalServer } from "../../shared/mcpServers.ts";
import type { App } from "../app.ts";
import type { PluginConfig } from "../config/plugin.ts";
import { AGENT_IMAGE } from "../containers/docker.ts";
import { connectServer, type ServerConnection } from "../mcp/connection.ts";
import type { SignInStore } from "../mcp/signInStore.ts";
import { pluginSource } from "../mcp/sources.ts";

const IDLE_MS = 15 * 60 * 1000;
const PLACEHOLDER_KEY = "placeholder";
const TRIAL_OWNER = "~trial";

const noSignIns: SignInStore = {
  get: () => undefined,
  save: () => undefined,
  updateTokens: () => undefined,
  refreshOnce: async () => undefined,
  remove: () => undefined,
  ownersOf: () => [],
  serversOf: () => [],
  secretsOf: () => [],
};

type Trial = { connection: ServerConnection; hash: string; idle: NodeJS.Timeout | undefined; calls: number };

export type Trials = {
  start(plugin: PluginConfig): ServerConnection | undefined;
  use<T>(plugin: PluginConfig, work: (connection: ServerConnection) => Promise<T>): Promise<T | undefined>;
  end(id: string): Promise<void>;
  close(): Promise<void>;
};

const localServerOf = ({ manifest: { server } }: PluginConfig): LocalServer | undefined =>
  server && { ...server, hosts: [] };

export const canStartUnasked = ({ manifest: { server } }: PluginConfig): boolean =>
  server !== undefined && (server.image === undefined || server.image === AGENT_IMAGE);

export function createTrials(app: App, idleMs = IDLE_MS): Trials {
  const trials = new Map<string, Trial>();

  const end = async (id: string) => {
    const trial = trials.get(id);
    trials.delete(id);
    clearTimeout(trial?.idle);
    await trial?.connection.close();
  };

  const trialOf = (plugin: PluginConfig): Trial | undefined => {
    const server = localServerOf(plugin);
    const existing = trials.get(plugin.id);
    if (!server || existing?.hash === plugin.hash) return existing;
    const host = {
      owner: TRIAL_OWNER,
      isTrial: true,
      containers: app.containers,
      limits: app.config.global.limits.container,
      secrets: { get: () => PLACEHOLDER_KEY },
      signIns: noSignIns,
    };
    const trial: Trial = {
      connection: connectServer(pluginSource(plugin, server), host, {
        onChange: () => undefined,
        onChanged: () => undefined,
        onEvent: () => undefined,
      }),
      hash: plugin.hash,
      idle: undefined,
      calls: 0,
    };
    void existing?.connection.close();
    clearTimeout(existing?.idle);
    trials.set(plugin.id, trial);
    return trial;
  };

  const restIdle = (id: string, trial: Trial) => {
    clearTimeout(trial.idle);
    if (trial.calls === 0 && trials.get(id) === trial) trial.idle = setTimeout(() => void end(id), idleMs).unref();
  };

  return {
    start: (plugin) => trialOf(plugin)?.connection,
    async use(plugin, work) {
      const trial = trialOf(plugin);
      if (!trial) return undefined;
      trial.calls += 1;
      clearTimeout(trial.idle);
      try {
        await trial.connection.ready;
        return await work(trial.connection);
      } finally {
        trial.calls -= 1;
        restIdle(plugin.id, trial);
      }
    },
    end,
    close: async () => void (await Promise.all([...trials.keys()].map(end))),
  };
}
