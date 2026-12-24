import type { App } from "../../src/server/app.ts";
import { sandboxOf } from "../../src/server/threads/lookup.ts";

type Options = { signal?: AbortSignal; timeoutSeconds?: number };

export const runAs = (app: App, agentId: string, command: string, { timeoutSeconds = 30, signal }: Options = {}) =>
  app.containers.run(sandboxOf(app, app.config.agents.get(agentId)!), {
    directory: "/workspace/chat",
    argv: ["bash", "-c", command],
    timeoutSeconds,
    signal,
  });
