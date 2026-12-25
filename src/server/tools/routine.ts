import { z } from "zod";
import type { RoutineInput } from "../../shared/types.ts";
import { DAYS, describeSchedule, parseSchedule, toCron } from "../../shared/schedule.ts";
import type { App } from "../app.ts";
import { agentAuthor } from "../config/author.ts";
import { clockTime } from "../config/schema.ts";
import { changeRoutine, createRoutine, routineOf } from "../routines.ts";
import type { ToolDefinition } from "../runtime/types.ts";
import { builtinTool } from "./define.ts";

const DAY_NAMES = DAYS.map((day) => day.toLowerCase());
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

const parameters = z.object({
  id: z.string().optional().describe("The id of an existing routine to change; leave out to create one"),
  title: z.string().min(1).max(100).optional(),
  task: z.string().min(1).optional().describe("What the thread should do. It sees only this text"),
  days: z.array(z.enum(DAY_NAMES)).min(1).optional().describe("Every day if left out"),
  time: clockTime.optional().describe('The user\'s local time, such as "08:00"'),
  enabled: z.boolean().optional().describe("false pauses the routine"),
  report_to_chat: z
    .boolean()
    .optional()
    .describe("true posts the report of each run in your main chat, for example a digest"),
});

type Request = z.infer<typeof parameters>;
type ScheduleRequest = Pick<Request, "days" | "time">;

function scheduleFrom({ days, time }: ScheduleRequest, current?: string): string | undefined {
  if (!days && !time) return undefined;
  const before = current === undefined ? null : parseSchedule(current);
  const chosenTime = time ?? before?.time;
  if (!chosenTime) throw new Error("Give the time, such as 08:00");
  const chosenDays = days?.map((day) => DAY_NAMES.indexOf(day)) ?? before?.days;
  if (!chosenDays && current !== undefined) throw new Error("Give the days as well");
  return toCron({ days: chosenDays ?? EVERY_DAY, time: chosenTime });
}

function toNewRoutine({ title, task, enabled = true, report_to_chat = false, ...when }: Request): RoutineInput {
  const schedule = scheduleFrom(when);
  if (!title || !task || !schedule) throw new Error("A new routine needs a title, a task and a time");
  return { title, task, schedule, on: null, model: null, enabled, report_to_chat };
}

function describeWhen({ days, time }: ScheduleRequest, isNew: boolean): string {
  if (days && time) return describeSchedule(toCron({ days: days.map((day) => DAY_NAMES.indexOf(day)), time }));
  if (days) return `Days: ${days.join(", ")}`;
  if (!time) return "";
  return isNew ? `Every day at ${time}` : `At ${time}`;
}

function describeReporting(reportsToChat: boolean | undefined): string {
  if (reportsToChat === undefined) return "";
  return reportsToChat ? "Posts its report in the main chat" : "Posts no report in the main chat";
}

function describeRequest({ id, title, task, enabled, report_to_chat, ...when }: Request): string {
  const heading = id ? `Change the routine ${id}` : "Create a routine";
  const state = enabled === undefined ? "" : enabled ? "Active" : "Paused";
  return [
    heading,
    title && `Title: ${title}`,
    describeWhen(when, !id),
    task && `Task: ${task}`,
    describeReporting(report_to_chat),
    state,
  ]
    .filter(Boolean)
    .join("\n");
}

async function save(app: App, agentId: string, request: Request): Promise<string> {
  const author = agentAuthor(agentId);
  if (!request.id) return `Created the routine ${await createRoutine(app, agentId, toNewRoutine(request), author)}.`;
  const { id, days, time, ...changes } = request;
  const schedule = scheduleFrom({ days, time }, routineOf(app, agentId, id).schedule);
  await changeRoutine(app, agentId, id, { ...changes, ...(schedule ? { schedule, on: null } : {}) }, author);
  return `Changed the routine ${id}.`;
}

export function routineTool(app: App, agentId: string): ToolDefinition {
  return builtinTool({
    name: "save_routine",
    description:
      "Create one of your scheduled routines, or change or pause one by its id. A routine starts a thread at a time on chosen days. " +
      "The user must approve it. A routine can also start on an event of a plugin; use propose_settings_change for that. Your existing routines are in routines.yaml.",
    parameters,
    effect: "outside",
    repeatable: false,
    alwaysAsks: true,
    describeCall: describeRequest,
    execute: async (request) => ({ text: await save(app, agentId, request) }),
  });
}
