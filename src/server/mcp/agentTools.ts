import { posix } from "node:path";
import type { CallToolResult, Tool } from "@modelcontextprotocol/sdk/types.js";
import type { ToolContext, ToolDefinition, ToolOutput } from "../runtime/types.ts";
import { markUntrusted } from "../tools/untrusted.ts";
import { CallFailure, type ServerConnection } from "./connection.ts";
import { cutText } from "./cutText.ts";
import type { ServerSource } from "./sources.ts";
import { isOfferedTo, toolName } from "./toolList.ts";

export type FileExchange = {
  read(conversationId: number, path: string, signal: AbortSignal): Promise<Buffer>;
  save(conversationId: number, name: string, data: Buffer): Promise<string>;
};

type Content = CallToolResult["content"][number];
type Schema = { properties?: Record<string, object> };

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const FILE_TOO_LARGE = `A file exchanged with a plugin or a connector can have at most ${MAX_FILE_BYTES / 1024 / 1024} MB`;
const MAX_FILES_PER_RESULT = 20;
const FILE_HINT = "The path of a file in your workspace, relative to your working directory. Its content is sent.";

const propertiesOf = ({ inputSchema }: Tool) => (inputSchema as Schema).properties ?? {};

function fileArguments(tool: Tool): string[] {
  const names = tool._meta?.["ritma/files"];
  return Array.isArray(names)
    ? names.filter((name) => typeof name === "string" && Object.hasOwn(propertiesOf(tool), name))
    : [];
}

const describeFiles = (id: string, tool: Tool, args: Record<string, unknown>) =>
  fileArguments(tool)
    .filter((name) => args[name] !== undefined)
    .map(
      (name) =>
        `Sends the content of ${typeof args[name] === "string" ? args[name] : JSON.stringify(args[name])} to ${id}`,
    )
    .join("\n");

function schemaWithPaths(tool: Tool): Tool["inputSchema"] {
  const properties = propertiesOf(tool);
  const describe = (name: string) => {
    const { description } = (properties[name] ?? {}) as { description?: unknown };
    return typeof description === "string" ? `${description}. ${FILE_HINT}` : FILE_HINT;
  };
  const paths = fileArguments(tool).map((name) => [name, { type: "string", description: describe(name) }]);
  return paths.length === 0
    ? tool.inputSchema
    : { ...tool.inputSchema, properties: { ...properties, ...Object.fromEntries(paths) } };
}

async function withFiles(
  tool: Tool,
  args: Record<string, unknown>,
  files: FileExchange,
  { conversationId, signal }: ToolContext,
) {
  const sent = { ...args };
  for (const name of fileArguments(tool)) {
    const path = args[name];
    if (path === undefined) continue;
    if (typeof path !== "string") throw new Error(`${name} must be the path of a file in your workspace`);
    sent[name] = {
      name: posix.basename(path),
      data: (await files.read(conversationId, path, signal)).toString("base64"),
    };
  }
  return sent;
}

function lastSegment(uri: string): string {
  const segment =
    uri
      .replace(/[?#].*$/, "")
      .split("/")
      .at(-1) ?? "";
  try {
    return posix.basename(decodeURIComponent(segment));
  } catch {
    return segment;
  }
}

const blobOf = (part: Content) =>
  part.type === "resource" && "blob" in part.resource && typeof part.resource.blob === "string"
    ? part.resource.blob
    : undefined;

async function describePart(part: Content, save: (name: string, data: Buffer) => Promise<string>): Promise<string> {
  const blob = blobOf(part);
  if (blob === undefined || part.type !== "resource") return part.type === "text" ? part.text : JSON.stringify(part);
  try {
    return `Saved the file ${await save(lastSegment(part.resource.uri) || "file", Buffer.from(blob, "base64"))}`;
  } catch (error) {
    return `The file could not be saved. ${error instanceof Error ? error.message : ""}`;
  }
}

async function toOutput(
  source: string,
  { content, structuredContent, isError }: CallToolResult,
  save: (name: string, data: Buffer) => Promise<string>,
): Promise<ToolOutput> {
  const images = content.flatMap((part) =>
    part.type === "image" ? [{ data: part.data, mimeType: part.mimeType }] : [],
  );
  const texts: string[] = [];
  let files = 0;
  for (const part of content) {
    if (part.type === "image") continue;
    const isOneTooMany = blobOf(part) !== undefined && ++files > MAX_FILES_PER_RESULT;
    if (!isOneTooMany) texts.push(await describePart(part, save));
  }
  if (files > MAX_FILES_PER_RESULT)
    texts.push(
      `${files - MAX_FILES_PER_RESULT} more files were not saved. A result can have at most ${MAX_FILES_PER_RESULT}.`,
    );
  const text = texts.join("\n") || (structuredContent ? JSON.stringify(structuredContent) : "(no text)");
  return { text: markUntrusted(source, cutText(text)), images, isError: isError === true };
}

function explainToAgent(source: string, error: unknown): unknown {
  if (!(error instanceof CallFailure)) return error;
  return new Error([error.summary, error.detail && markUntrusted(source, error.detail)].filter(Boolean).join("\n"));
}

export function agentTools(
  { kind, id }: Pick<ServerSource, "kind" | "id">,
  connection: ServerConnection,
  files: FileExchange,
  agentId: string,
): ToolDefinition[] {
  const meta = kind === "plugin" ? { "ritma/agent": agentId } : undefined;
  return connection
    .tools()
    .filter((tool) => isOfferedTo("model", tool))
    .map((tool) => {
      const source = `${kind} ${id}, tool ${tool.name}`;
      return {
        name: toolName(id, tool.name),
        description: tool.description ?? tool.name,
        parameters: schemaWithPaths(tool),
        effect: "outside",
        repeatable: false,
        describeCall: (args) => describeFiles(id, tool, args),
        async execute(args, context) {
          const sent = await withFiles(tool, args, files, context);
          const result = await connection.call(tool.name, sent, context.signal, meta).catch((error) => {
            throw explainToAgent(source, error);
          });
          return toOutput(source, result, (name, data) => files.save(context.conversationId, name, data));
        },
      };
    });
}
