import type { Connections } from "../../shared/types.ts";
import { isUsable } from "../usableConnection.ts";

export type ProviderModels = { provider: string; models: string[] };

export function usableModels({ anthropic, openai, endpoints }: Connections): ProviderModels[] {
  const providers = [
    { ...anthropic, title: "Anthropic" },
    { ...openai, title: "OpenAI" },
    ...endpoints.map((endpoint) => ({ ...endpoint, title: endpoint.id })),
  ];
  return providers.filter(isUsable).map(({ title, models }) => ({ provider: title, models }));
}
