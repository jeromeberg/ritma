import { z } from "zod";
import type { Report } from "../../shared/types.ts";
import type { ToolDefinition } from "../runtime/types.ts";
import { builtinTool } from "./define.ts";

type NewThreadRequest = { title: string; task: string; when: string; agent?: string };

export type ThreadChange = { thread: string; action: "cancel" | "reschedule" | "answer"; when?: string; text?: string };

export type ThreadActions = {
  start(conversationId: number, callTaskId: number, request: NewThreadRequest): string;
  listAgents(conversationId: number): string;
  list(conversationId: number): string;
  change(conversationId: number, request: ThreadChange): Promise<string>;
  finish(conversationId: number, outcome: "succeeded" | "failed", report: Report): void;
};

const WHEN_HINT = '"now", "tonight" for the night window, or a local time such as 2026-01-31T09:00';

const newThread = {
  title: z.string().min(1).max(100),
  task: z.string().min(1),
  when: z.string().default("now").describe(WHEN_HINT),
};

export function delegationTools(actions: ThreadActions): ToolDefinition[] {
  return [
    builtinTool({
      name: "delegate",
      description:
        "Start a thread in another agent's list. It costs money and the agent sees only the task text, so do small tasks yourself " +
        "and include everything the agent needs. You receive its report as a message when it ends.",
      parameters: z.object({ agent: z.string().describe("The agent's id, from list_agents"), ...newThread }),
      effect: "none",
      repeatable: true,
      execute: async (request, { conversationId, callTaskId }) => ({
        text: actions.start(conversationId, callTaskId, request),
      }),
    }),
    builtinTool({
      name: "list_agents",
      description:
        "List the other agents with what they are for, and their threads by status. Shows ids and reports only for threads you created.",
      parameters: z.object({}),
      effect: "none",
      repeatable: true,
      execute: async (_args, { conversationId }) => ({ text: actions.listAgents(conversationId) }),
    }),
  ];
}

export function chatThreadTools(actions: ThreadActions): ToolDefinition[] {
  return [
    builtinTool({
      name: "start_thread",
      description:
        "Start longer work in a separate thread of your own, so this chat stays free. The thread sees only the task text, " +
        "so include everything it needs. You receive its report as a message when it ends.",
      parameters: z.object(newThread),
      effect: "none",
      repeatable: true,
      execute: async (request, { conversationId, callTaskId }) => ({
        text: actions.start(conversationId, callTaskId, request),
      }),
    }),
    builtinTool({
      name: "list_threads",
      description: "List your recent threads with their id, status and final report.",
      parameters: z.object({}),
      effect: "none",
      repeatable: true,
      execute: async (_args, { conversationId }) => ({ text: actions.list(conversationId) }),
    }),
    builtinTool({
      name: "change_thread",
      description:
        "Cancel a thread, move one that has not started to another time, or answer one that waits with a question. " +
        "Only for your own threads and those you created. Answer only what you know; leave decisions to the user.",
      parameters: z.object({
        thread: z.string().describe("The thread's id, from list_threads or list_agents"),
        action: z.enum(["cancel", "reschedule", "answer"]),
        when: z.string().optional().describe(`For reschedule: ${WHEN_HINT}`),
        text: z.string().optional().describe("For answer: your answer"),
      }),
      effect: "workspace",
      repeatable: false,
      execute: async (request, { conversationId }) => ({ text: await actions.change(conversationId, request) }),
    }),
  ];
}

export const FINISH_THREAD = "finish_thread";

export function finishThreadTool(actions: ThreadActions): ToolDefinition {
  return builtinTool({
    name: FINISH_THREAD,
    description:
      "End this thread with a short report. Call it once, on its own, when the work is done or cannot be done.",
    parameters: z.object({
      outcome: z.enum(["succeeded", "failed"]),
      done: z.string().describe("What was done"),
      result: z.string().describe("The result, or where to find it"),
      unresolved: z.string().default("").describe("Anything still open; empty if nothing"),
    }),
    effect: "none",
    repeatable: true,
    async execute({ outcome, ...report }, { conversationId }) {
      actions.finish(conversationId, outcome, report);
      return { text: "Thread finished.", endsRun: true };
    },
  });
}
