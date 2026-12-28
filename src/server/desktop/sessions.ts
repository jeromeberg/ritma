import { DESKTOP_MEMORY_MB, type DesktopState } from "../../shared/desktop.ts";
import type { App } from "../app.ts";
import { modelOf } from "../models.ts";
import { UserError } from "../errors.ts";
import { createDesktopSession, type DesktopSession } from "./session.ts";

export type DesktopSessions = {
  of(agentId: string): DesktopSession;
  state(agentId: string): DesktopState | null;
  stopIdle(): Promise<void>;
  close(): void;
};

const IDLE_MS = 15 * 60 * 1_000;
const CHECK_MS = 60_000;

const megabytes = (memory: string) => Number(memory.slice(0, -1)) * (memory.endsWith("g") ? 1024 : 1);

export function createDesktopSessions(app: App, idleMs = IDLE_MS): DesktopSessions {
  const sessions = new Map<string, DesktopSession>();
  const agentWithDesktop = (agentId: string) => {
    const agent = app.config.agents.get(agentId);
    return agent?.desktop ? agent : undefined;
  };

  const memoryProblem = () => {
    const { memory } = app.config.global.limits.container;
    if (megabytes(memory) >= DESKTOP_MEMORY_MB) return null;
    return `The desktop needs about 1 GB of memory, but containers get ${memory}. Raise the limit in General settings.`;
  };

  const open = (agentId: string) =>
    createDesktopSession({
      idleMs,
      memoryProblem,
      startComputer: () => app.containers.computers.start(agentId),
      isBusy: async (conversationId) => (await app.runtime.status(conversationId)).busy,
      changed: app.changed,
    });

  const of = (agentId: string) => {
    if (!agentWithDesktop(agentId)) throw new UserError("This agent has no desktop");
    const session = sessions.get(agentId) ?? open(agentId);
    sessions.set(agentId, session);
    return session;
  };

  const stopIdle = async () => {
    await Promise.all(
      [...sessions].map(([agentId, session]) => (agentWithDesktop(agentId) ? session.stopWhenIdle() : session.end())),
    );
  };
  const timer = setInterval(
    () => stopIdle().catch((error) => app.reportError(`The desktop could not be stopped: ${error}`)),
    CHECK_MS,
  ).unref();
  app.containers.computers.onStop((agentId) => sessions.get(agentId)?.forget());

  return {
    of,
    stopIdle,
    state(agentId) {
      const agent = agentWithDesktop(agentId);
      if (!agent) return null;
      const state = sessions.get(agentId)?.state() ?? { running: false, control: "agent" };
      return {
        ...state,
        modelSeesImages: app.runtime.readsImages(modelOf(app.config, agent)),
        memoryProblem: memoryProblem(),
      };
    },
    close: () => clearInterval(timer),
  };
}
