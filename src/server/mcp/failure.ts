import { SseError } from "@modelcontextprotocol/sdk/client/sse.js";
import { StreamableHTTPError } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { McpError } from "@modelcontextprotocol/sdk/types.js";

const MAX_DETAIL = 600;
const SHORTEST_HIDDEN = 4;
export const HTTP_UNAUTHORIZED = 401;
const HTTP_NOT_FOUND = 404;
const SSE_POST_FAILURE = /^Error POSTing to endpoint \(HTTP (\d{3})\)/;

function httpStatusOf(error: unknown): number | undefined {
  if (error instanceof StreamableHTTPError || error instanceof SseError) return error.code;
  if (!(error instanceof Error) || error instanceof McpError) return undefined;
  const status = SSE_POST_FAILURE.exec(error.message)?.[1];
  return status === undefined ? undefined : Number(status);
}

export const isUnauthorized = (error: unknown): boolean => httpStatusOf(error) === HTTP_UNAUTHORIZED;
export const isSessionLost = (error: unknown): boolean => httpStatusOf(error) === HTTP_NOT_FOUND;

function messageOf(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const { cause } = error;
  const reason = cause instanceof Error ? cause.message || ("code" in cause ? String(cause.code) : "") : "";
  return reason ? `${error.message}: ${reason}` : error.message;
}

export function withoutSecrets(text: string, secrets: string[]): string {
  const parts = secrets
    .flatMap((secret) => [secret, ...secret.split(/\s+/)])
    .filter(({ length }) => length >= SHORTEST_HIDDEN);
  return parts
    .sort((a, b) => b.length - a.length)
    .reduce((cleaned, secret) => cleaned.replaceAll(secret, "[hidden]"), text);
}

export function describeFailure(error: unknown, errorOutput: string, secrets: string[]): string {
  const text = [messageOf(error), errorOutput].filter(Boolean).join("\n");
  const cleaned = withoutSecrets(text, secrets);
  return cleaned.length > MAX_DETAIL ? `${cleaned.slice(0, MAX_DETAIL)} [cut]` : cleaned;
}
