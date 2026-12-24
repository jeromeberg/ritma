import type { RoutineSummary } from "../../shared/types.ts";
import type { App } from "../app.ts";
import type { AgentConfig, Routine } from "../config/schema.ts";
import { routineOf } from "../routines.ts";
import type { StoredThread } from "../store/threads.ts";
import { createThread } from "./create.ts";
import { nextRunAfter } from "./timing.ts";

function missedSince(app: App, { enabled, schedule }: Routine, lastCheck: number | undefined): number | undefined {
  if (!enabled || !schedule || lastCheck === undefined) return undefined;
  const due = nextRunAfter(schedule, app.config.global.timezone, lastCheck);
  return due !== null && due <= app.now() ? due : undefined;
}

function runIfDue(app: App, agent: AgentConfig, id: string, routine: Routine) {
  const due = missedSince(app, routine, app.store.routineChecks.lastCheck(agent.id, id));
  try {
    if (due === undefined) return;
    const { title, task, model = null } = routine;
    createThread(app, {
      agentId: agent.id,
      title,
      task,
      model,
      createdByThread: null,
      origin: `routine:${agent.id}:${id}:${due}`,
      by: `routine ${id}`,
    });
  } finally {
    app.store.routineChecks.setLastCheck(agent.id, id, app.now());
  }
}

export function runRoutineNow(app: App, agentId: string, id: string): StoredThread {
  const { title, task, model = null } = routineOf(app, agentId, id);
  return createThread(app, { agentId, title, task, model, createdByThread: null, by: `you, with routine ${id}` });
}

function forgetRemovedRoutines(app: App) {
  for (const { agentId, routineId } of app.store.routineChecks.known()) {
    const routines = app.config.agents.get(agentId)?.routines ?? {};
    if (!Object.hasOwn(routines, routineId)) app.store.routineChecks.forget(agentId, routineId);
  }
}

export function runDueRoutines(app: App) {
  forgetRemovedRoutines(app);
  for (const agent of app.config.agents.values()) {
    for (const [id, routine] of Object.entries(agent.routines)) {
      try {
        runIfDue(app, agent, id, routine);
      } catch (error) {
        app.reportError(`The routine ${id} of ${agent.name} failed: ${error}`);
      }
    }
  }
}

export function summarizeRoutines(app: App, agent: AgentConfig): RoutineSummary[] {
  return Object.entries(agent.routines).map(
    ([id, { title, task, schedule = null, on = null, enabled, model = null }]) => ({
      id,
      title,
      task,
      schedule,
      on,
      model,
      enabled,
      nextRun: enabled && schedule ? nextRunAfter(schedule, app.config.global.timezone, app.now()) : null,
    }),
  );
}
