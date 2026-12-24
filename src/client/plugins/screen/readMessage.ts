import { isRecord } from "../../../shared/isRecord.ts";

type RequestId = string | number;
export type ScreenMessage = { id: RequestId | undefined; method: string; params: Record<string, unknown> };

const MAX_NAME_LENGTH = 200;

const isShortText = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= MAX_NAME_LENGTH;
const isRequestId = (value: unknown): value is RequestId => isShortText(value) || Number.isFinite(value);

export function readMessage(data: unknown): ScreenMessage | undefined {
  if (!isRecord(data) || data.jsonrpc !== "2.0" || !isShortText(data.method)) return undefined;
  if (data.id !== undefined && !isRequestId(data.id)) return undefined;
  return { id: data.id, method: data.method, params: isRecord(data.params) ? data.params : {} };
}
