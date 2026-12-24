import type { ViewToolResult } from "../../shared/plugins.ts";
import { UserError } from "../errors.ts";
import { CallFailure, type ServerConnection } from "../mcp/connection.ts";
import { isOfferedTo } from "../mcp/toolList.ts";

export async function callFromView(
  connection: ServerConnection,
  name: string,
  args: Record<string, unknown>,
  signal: AbortSignal,
): Promise<ViewToolResult> {
  const tool = connection.tools().find((each) => each.name === name);
  if (tool && !isOfferedTo("app", tool)) throw new UserError("This tool is not for the screen");
  try {
    const { content, structuredContent, isError } = await connection.call(name, args, signal);
    return { content, ...(structuredContent ? { structuredContent } : {}), ...(isError ? { isError } : {}) };
  } catch (error) {
    if (error instanceof CallFailure) throw new UserError(error.message);
    throw error;
  }
}
