import type { TerminalState } from "../../shared/terminal.ts";
import type { App } from "../app.ts";
import { UserError } from "../errors.ts";
import { sandboxOf } from "../threads/lookup.ts";
import { createTerminalSession, type TerminalSession } from "./session.ts";

export type TerminalSessions = {
  of(agentId: string): TerminalSession;
  state(agentId: string): TerminalState | null;
  endUnwanted(): Promise<void>;
  close(): void;
};

const IDLE_MS = 12 * 60 * 60 * 1_000;
const CHECK_MS = 60_000;

export function createTerminalSessions(app: App, idleMs = IDLE_MS): TerminalSessions {
  const sessions = new Map<string, TerminalSession>();
  const agentWithShell = (agentId: string) => {
    const agent = app.config.agents.get(agentId);
    return agent?.tools.includes("shell") ? agent : undefined;
  };

  const startContainer = async (agentId: string) => {
    const agent = agentWithShell(agentId);
    if (!agent) throw new UserError("This agent has no shell");
    return { name: await app.containers.start(sandboxOf(app, agent)), isComputer: agent.computer };
  };

  const endUnwanted = async () => {
    await Promise.all(
      [...sessions].map(([agentId, session]) => (agentWithShell(agentId) ? session.endWhenIdle() : session.end())),
    );
  };
  const timer = setInterval(
    () => endUnwanted().catch((error) => app.reportError(`A terminal could not be ended: ${error}`)),
    CHECK_MS,
  ).unref();

  return {
    endUnwanted,
    of(agentId) {
      if (!agentWithShell(agentId)) throw new UserError("This agent has no shell");
      const session =
        sessions.get(agentId) ??
        createTerminalSession({ idleMs, changed: app.changed, startContainer: () => startContainer(agentId) });
      sessions.set(agentId, session);
      return session;
    },
    state: (agentId) => (agentWithShell(agentId) ? { running: sessions.get(agentId)?.isRunning() ?? false } : null),
    close: () => clearInterval(timer),
  };
}
