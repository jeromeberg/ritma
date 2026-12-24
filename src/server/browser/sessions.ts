import type { ControlState } from "../../shared/live.ts";
import type { App } from "../app.ts";
import { UserError } from "../errors.ts";
import { type BrowserSession, createBrowserSession } from "./session.ts";

export type BrowserSessions = {
  of(agentId: string): BrowserSession;
  state(agentId: string): ControlState | null;
  endUnwanted(): Promise<void>;
};

export function createBrowserSessions(app: App): BrowserSessions {
  const sessions = new Map<string, BrowserSession>();
  const hasBrowser = (agentId: string) => app.config.agents.get(agentId)?.tools.includes("browser") ?? false;

  const open = (agentId: string) =>
    createBrowserSession({
      startContainer: () => app.containers.startBrowser(agentId, app.config.global.limits.container),
      stopContainer: () => app.containers.stopBrowser(agentId),
      isAlive: app.containers.isAlive,
      isBusy: async (conversationId) => (await app.runtime.status(conversationId)).busy,
      changed: app.changed,
    });

  const of = (agentId: string) => {
    if (!hasBrowser(agentId)) throw new UserError("This agent has no browser");
    const session = sessions.get(agentId) ?? open(agentId);
    sessions.set(agentId, session);
    return session;
  };
  return {
    of,
    state: (agentId) =>
      hasBrowser(agentId) ? (sessions.get(agentId)?.state() ?? { running: false, control: "agent" }) : null,
    async endUnwanted() {
      await Promise.all([...sessions].filter(([agentId]) => !hasBrowser(agentId)).map(([, session]) => session.end()));
    },
  };
}
