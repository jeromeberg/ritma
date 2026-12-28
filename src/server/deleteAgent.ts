import { ORCHESTRATOR_ID } from "../shared/app.ts";
import type { App } from "./app.ts";
import { UserError } from "./errors.ts";
import type { StoredThread } from "./store/threads.ts";
import { cancelThread } from "./threads/control.ts";

async function endChat(app: App, { id, conversationId }: StoredThread) {
  if (conversationId !== null) await app.runtime.abort(conversationId);
  app.store.approvals.withdrawForThread(id, app.now());
  app.store.threads.setNeedsYou(id, null);
}

async function endThreads(app: App, agentId: string) {
  for (const thread of app.store.threads.unfinishedOf(agentId))
    await (thread.kind === "work" ? cancelThread(app, thread.id) : endChat(app, thread));
}

async function removeRest(app: App, agentId: string) {
  app.servers.forgetAgent(agentId);
  await endThreads(app, agentId);
  await Promise.all([app.browsers.endUnwanted(), app.terminals.endUnwanted(), app.desktops.stopIdle()]);
  await app.containers.removeAgent(agentId);
  app.fullComputers.delete(agentId);
  app.workspaceChanges.delete(agentId);
}

export async function deleteAgent(app: App, agentId: string) {
  if (agentId === ORCHESTRATOR_ID) throw new UserError("Ritma cannot be deleted. The other agents need it.");
  await app.containers.requireDocker();
  await endThreads(app, agentId);
  await app.config.removeAgent(agentId);
  await removeRest(app, agentId).catch((error) =>
    app.reportError(`${agentId} was deleted, but something it used is left: ${error}`),
  );
  app.changed();
}
