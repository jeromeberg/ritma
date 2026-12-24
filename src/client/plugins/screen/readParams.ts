import { isRecord } from "../../../shared/isRecord.ts";
import { invalidParams } from "./protocolErrors.ts";

export const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_ARGUMENT_CHARACTERS = 20 * 1024 * 1024;
const MAX_FILE_NAME_LENGTH = 200;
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
  const safeName = name.toWellFormed().replace(UNSAFE_IN_FILE_NAMES, "_").replace(/^\.+/, "_").slice(-MAX_FILE_NAME_LENGTH);
  return { name: safeName, data };
}
