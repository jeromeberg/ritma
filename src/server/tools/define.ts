import { z } from "zod";
import type { ToolContext, ToolDefinition, ToolEffect, ToolOutput } from "../runtime/types.ts";

type BuiltinTool<Schema extends z.ZodObject> = {
  name: string;
  description: string;
  parameters: Schema;
  effect: ToolEffect;
  repeatable: boolean;
  alwaysAsks?: boolean;
  describeCall?(args: z.infer<Schema>): string;
  execute(args: z.infer<Schema>, context: ToolContext): Promise<ToolOutput>;
};

export function builtinTool<Schema extends z.ZodObject>(tool: BuiltinTool<Schema>): ToolDefinition {
  const { $schema: _schema, ...parameters } = z.toJSONSchema(tool.parameters, { io: "input" });
  const { describeCall } = tool;
  return {
    ...tool,
    parameters,
    execute: (args, context) => tool.execute(tool.parameters.parse(args), context),
    describeCall: (args) => {
      const parsed = tool.parameters.safeParse(args);
      return describeCall && parsed.success ? describeCall(parsed.data) : "";
    },
  };
}
