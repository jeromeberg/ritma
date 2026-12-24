import type { AssistantMessage, ToolResultMessage } from "@earendil-works/pi-ai";
import {
  type AfterToolsDecision,
  defineExtension,
  defineSignal,
  defineTask,
  type EntryRecord,
  GenerationTask,
  hook,
  hookTask,
  section,
  ToolResultEntry,
  ToolTask,
} from "@earendil-works/pi-durable";
import { bool, obj } from "@earendil-works/pi-schema";
import type { ToolRequest } from "../../shared/types.ts";
import type { PromptSections, RuntimeHost } from "./types.ts";

export const CORE_EXTENSION = "core";
export const APPROVAL_KEY = "decision";
export const Approval = defineSignal({ name: "app.approval", version: 1, schema: obj({ allow: bool() }) });

const StopRun = defineTask<null, { phase: "stop" }, AfterToolsDecision>({
  name: "app.stop-run",
  version: 1,
  initial: () => ({ phase: "stop" }),
  phases: {
    stop: (_task, runtime, context) =>
      runtime.commit(
        () => ({ status: "terminal", outcome: { status: "completed", result: { terminate: true } } }),
        context,
      ),
  },
  abort: (_task, runtime, context) =>
    runtime.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }), context),
});

function wasInterrupted(entry: EntryRecord | undefined): boolean {
  return (
    ToolResultEntry.is(entry) &&
    entry.data.diagnostics.some(({ code }) => code === "interrupted" || code === "restart_limit")
  );
}

function interruptedCalls(assistant: EntryRecord | undefined, results: (EntryRecord | undefined)[]): ToolRequest[] {
  const interrupted = new Set(
    results.filter(wasInterrupted).map((entry) => (entry!.model![0] as ToolResultMessage).toolCallId),
  );
  const content = (assistant?.model?.[0] as AssistantMessage | undefined)?.content ?? [];
  return content.flatMap((part) =>
    part.type === "toolCall" && interrupted.has(part.id)
      ? [{ callId: part.id, name: part.name, arguments: part.arguments }]
      : [],
  );
}

function promptSection(host: RuntimeHost, key: keyof PromptSections) {
  return section(key, ({ conversationId }) => host.renderPrompt(conversationId)[key] || undefined);
}

export function createCoreExtension(host: RuntimeHost) {
  return defineExtension({
    name: CORE_EXTENSION,
    tasks: [StopRun],
    sections: [promptSection(host, "role"), promptSection(host, "memory"), promptSection(host, "environment")],
    hooks: [
      hook(ToolTask, {
        beforeTool: async (call, api, context) => {
          const answer = await api.readSignal(Approval, APPROVAL_KEY, context);
          const pending = {
            callId: call.id,
            name: call.name,
            arguments: call.arguments,
            conversationId: api.conversationId,
            callTaskId: api.taskId,
          };
          const verdict = host.authorize(pending, answer?.kind === "value" ? answer.value.allow : undefined);
          if (verdict.decision === "allow") return undefined;
          if (verdict.decision === "ask") return { sleep: { signals: [Approval.key(APPROVAL_KEY)] } };
          return { block: verdict.reason };
        },
      }),
      hook(GenerationTask, {
        afterTools: async (assistantId, resultIds, api, context) => {
          const assistant = await api.entry(assistantId, context);
          const results = await Promise.all(resultIds.map((id) => api.entry(id, context)));
          const next = await host.afterRound(api.conversationId, interruptedCalls(assistant, results));
          return next === "stop" ? { tasks: [hookTask(StopRun, null)] } : undefined;
        },
        onRunEnd: (_end, api) => host.runEnded(api.conversationId),
      }),
    ],
  });
}
