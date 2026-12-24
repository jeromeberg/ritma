import type { App } from "../app.ts";

export function countWorkspaceChange(app: App, agentId: string) {
  app.workspaceChanges.set(agentId, (app.workspaceChanges.get(agentId) ?? 0) + 1);
  app.changed();
}
