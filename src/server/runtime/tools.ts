import type { JsonObject, ToolRegistration } from "@earendil-works/pi-durable";
import type { ToolDefinition, ToolOutput } from "./types.ts";

const OUTPUT_LIMITS = { maxBytes: 50_000, maxLines: 2_000, retain: "tail" } as const;

function toResult({ text, images = [], isError = false, endsRun = false }: ToolOutput) {
  const content = [
    ...(text === undefined ? [] : [{ type: "text" as const, text }]),
    ...images.map((image) => ({ type: "image" as const, ...image })),
  ];
  return {
    ...(content.length === 0 ? {} : { output: content }),
    isError,
    ...(endsRun ? { control: { terminate: true } } : {}),
  };
}

export function toRegistration(tool: ToolDefinition): ToolRegistration<any> {
  return {
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters,
    replay: tool.repeatable ? "safe" : "unsafe",
    outputLimits: OUTPUT_LIMITS,
    execute: async (args: JsonObject, api, context) => {
      const output = await tool.execute(args, {
        conversationId: api.conversationId,
        callTaskId: api.taskId,
        signal: context.abortSignal ?? new AbortController().signal,
        stream: (text) => api.output(text),
      });
      return toResult(output);
    },
  };
}
