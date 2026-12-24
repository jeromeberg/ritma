import { createHash } from "node:crypto";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import type { McpTool } from "../../shared/types.ts";
import { cutText } from "./cutText.ts";

export const MAX_TOOL_NAME = 64;
const HASH_LENGTH = 8;
export const LONGEST_KEPT_NAME = MAX_TOOL_NAME - HASH_LENGTH - 1;
const MAX_PAGES = 50;
const MAX_TOOLS = 200;
const MAX_DESCRIPTION = 10_000;
const MAX_LIST_CHARACTERS = 1_000_000;

const visibilityOf = ({ _meta }: Tool): unknown => (_meta?.ui as { visibility?: unknown } | undefined)?.visibility;

export function isOfferedTo(audience: "model" | "app", tool: Tool): boolean {
  const visibility = visibilityOf(tool);
  return !Array.isArray(visibility) || visibility.includes(audience);
}

export const isReadOnly = ({ annotations }: Tool): boolean => annotations?.readOnlyHint === true;

const hashOf = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, HASH_LENGTH);

export function toolName(server: string, tool: string): string {
  const wanted = `mcp__${server}__${tool}`;
  const allowed = wanted.replace(/[^a-zA-Z0-9_-]/g, "_");
  if (allowed === wanted && wanted.length <= MAX_TOOL_NAME) return wanted;
  return `${allowed.slice(0, LONGEST_KEPT_NAME)}_${hashOf(tool)}`;
}

function checkSize(tools: Tool[]) {
  if (tools.length > MAX_TOOLS) throw new Error(`The server offers more than ${MAX_TOOLS} tools`);
  if (JSON.stringify(tools).length > MAX_LIST_CHARACTERS) throw new Error("The list of tools is too long");
}

const withShortDescription = (tool: Tool): Tool =>
  tool.description === undefined ? tool : { ...tool, description: cutText(tool.description, MAX_DESCRIPTION) };

function withoutRepeats(server: string, tools: Tool[]): Tool[] {
  const byName = new Map<string, Tool>();
  for (const tool of tools) if (!byName.has(toolName(server, tool.name))) byName.set(toolName(server, tool.name), tool);
  return [...byName.values()];
}

export async function listAllTools(server: string, client: Client): Promise<Tool[]> {
  const listed: Tool[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { tools, nextCursor } = await client.listTools(cursor === undefined ? {} : { cursor });
    listed.push(...tools.map(withShortDescription));
    checkSize(listed);
    if (!nextCursor || nextCursor === cursor) break;
    cursor = nextCursor;
  }
  return withoutRepeats(server, listed);
}

export function describeTool(server: string, tool: Tool): McpTool {
  const { name, title, description = "", annotations } = tool;
  return {
    name: toolName(server, name),
    title: title ?? annotations?.title ?? name,
    description,
    readOnly: isReadOnly(tool),
  };
}

export const describeAgentTools = (server: string, tools: Tool[]): McpTool[] =>
  tools.filter((tool) => isOfferedTo("model", tool)).map((tool) => describeTool(server, tool));
