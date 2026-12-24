import type { GlobalConfig } from "./schema.ts";

export function providerKeyVariable(
  { anthropic, openai, compatible }: GlobalConfig["providers"],
  providerId: string,
): string | undefined {
  if (providerId === "anthropic") return anthropic?.api_key_env;
  if (providerId === "openai") return openai?.auth === "api_key" ? openai.api_key_env : undefined;
  return compatible[providerId]?.api_key_env;
}
