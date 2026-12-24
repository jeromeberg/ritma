import { isRecord } from "../../../shared/isRecord.ts";
import { MAX_PAGE_TEXT } from "../../../shared/plugins.ts";
import { invalidParams } from "./protocolErrors.ts";

export const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_ARGUMENT_CHARACTERS = 20 * 1024 * 1024;
const MAX_FILE_NAME_LENGTH = 200;
const MAX_LINK_LENGTH = 2_000;
const MAX_TASK_LENGTH = 10_000;
const INVISIBLE = /(?![\n\t])[\p{Cc}\p{Cf}]/gu;
const TOOL_NAME = /^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,127}$/;
const UNSAFE_IN_FILE_NAMES = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069/\\]/g;

export type ToolCall = { name: string; values: Record<string, unknown> };
export type ScreenFile = { name: string; data: ArrayBuffer };

function toPlainJson(value: Record<string, unknown>): Record<string, unknown> {
  let text: string;
  try {
    text = JSON.stringify(value);
  } catch {
    throw invalidParams("The arguments cannot be written as JSON");
  }
  if (text.length > MAX_ARGUMENT_CHARACTERS) throw invalidParams("The arguments are too large");
  return JSON.parse(text) as Record<string, unknown>;
}

export function readToolCall({ name, arguments: values = {} }: Record<string, unknown>): ToolCall {
  if (typeof name !== "string" || !TOOL_NAME.test(name)) throw invalidParams("The tool name is not valid");
  if (!isRecord(values)) throw invalidParams("The arguments must be an object");
  return { name, values: toPlainJson(values) };
}

export function readFile({ name, data }: Record<string, unknown>): ScreenFile {
  if (typeof name !== "string" || !name.trim()) throw invalidParams("The file needs a name");
  if (!(data instanceof ArrayBuffer)) throw invalidParams("The file content must be an ArrayBuffer");
  if (data.byteLength > MAX_FILE_BYTES) throw invalidParams("The file is too large");
  const safeName = name
    .toWellFormed()
    .replace(UNSAFE_IN_FILE_NAMES, "_")
    .replace(/^\.+/, "_")
    .slice(-MAX_FILE_NAME_LENGTH);
  return { name: safeName, data };
}

export function readLink({ url }: Record<string, unknown>): string {
  const link = typeof url === "string" && url.length <= MAX_LINK_LENGTH ? URL.parse(url) : null;
  if (!link || !["https:", "http:"].includes(link.protocol))
    throw invalidParams("The address must start with https:// or http://");
  if (link.username || link.password) throw invalidParams("The address must not contain a user name or a password");
  return link.href;
}

const withoutInvisible = (text: string) => text.toWellFormed().replace(INVISIBLE, "");
const textOf = (content: unknown) => (isRecord(content) && content.type === "text" ? content.text : undefined);

export function readTask({ role, content }: Record<string, unknown>): string {
  const text = role === "user" ? textOf(content) : undefined;
  if (typeof text !== "string" || !text.trim()) throw invalidParams("The message must be a text from the user");
  if (text.length > MAX_TASK_LENGTH) throw invalidParams("The message is too long");
  return withoutInvisible(text);
}

export function readContext({ content = [] }: Record<string, unknown>): string {
  const texts = Array.isArray(content) ? content.map(textOf) : [undefined];
  if (!texts.every((text) => typeof text === "string")) throw invalidParams("The context must be a list of texts");
  const text = withoutInvisible(texts.join("\n")).trim();
  if (text.length > MAX_PAGE_TEXT) throw invalidParams("The context is too long");
  return text;
}
