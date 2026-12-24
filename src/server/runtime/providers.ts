import type { Model, MutableModels, Provider } from "@earendil-works/pi-ai";
import { createModels, createProvider } from "@earendil-works/pi-ai/models";
import { openAICompletionsApi } from "@earendil-works/pi-ai/api/openai-completions.lazy";
import { anthropicProvider } from "@earendil-works/pi-ai/providers/anthropic";
import { openaiProvider } from "@earendil-works/pi-ai/providers/openai";
import { isClaudeSubscriptionToken } from "../config/claudeSubscription.ts";
import { providerKeyVariable } from "../config/providerKey.ts";
import type { GlobalConfig } from "../config/schema.ts";
import type { Secrets } from "../config/secrets.ts";
import { createCredentialStore } from "./credentials.ts";

type CompatibleProvider = GlobalConfig["providers"]["compatible"][string];

export type ProviderCatalog = {
  readonly models: MutableModels;
  configure(config: GlobalConfig): void;
  isPriceKnown(reference: string): boolean;
  usesChatGPT(): boolean;
  isSignedIn(): Promise<boolean>;
};

export function splitReference(reference: string): { provider: string; modelId: string } {
  const separator = reference.indexOf("/");
  return { provider: reference.slice(0, separator), modelId: reference.slice(separator + 1) };
}

function toCompatibleModel(
  providerId: string,
  provider: CompatibleProvider,
  model: CompatibleProvider["models"][number],
): Model<"openai-completions"> {
  return {
    id: model.id,
    name: model.id,
    api: "openai-completions",
    provider: providerId,
    baseUrl: provider.base_url,
    reasoning: model.reasoning,
    input: model.images ? ["text", "image"] : ["text"],
    cost: { input: model.price?.input ?? 0, output: model.price?.output ?? 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: model.context_window,
    maxTokens: model.max_tokens,
    compat: { supportsStore: false, supportsReasoningEffort: model.reasoning, maxTokensField: "max_tokens" },
  };
}

function createCompatibleProvider(id: string, provider: CompatibleProvider): Provider {
  return createProvider({
    id,
    baseUrl: provider.base_url,
    auth: {
      apiKey: {
        name: id,
        resolve: async ({ credential }) => {
          if (credential?.key) return { auth: { apiKey: credential.key } };
          return provider.api_key_env ? undefined : { auth: { apiKey: "none" } };
        },
      },
    },
    models: provider.models.map((model) => toCompatibleModel(id, provider, model)),
    api: openAICompletionsApi(),
  });
}

function configuredProviders({ providers }: GlobalConfig): Provider[] {
  return [
    ...(providers.anthropic ? [anthropicProvider()] : []),
    ...(providers.openai ? [openaiProvider()] : []),
    ...Object.entries(providers.compatible).map(([id, provider]) => createCompatibleProvider(id, provider)),
  ];
}

export function createProviderCatalog(
  credentialsPath: string,
  secrets: Secrets,
  fixedProviders: Provider[],
): ProviderCatalog {
  let current: GlobalConfig | undefined;
  const usesChatGPT = () => current?.providers.openai?.auth === "chatgpt";
  const apiKey = (providerId: string) => {
    const variable = current && providerKeyVariable(current.providers, providerId);
    return variable && secrets.get(variable);
  };
  const credentials = createCredentialStore(credentialsPath, {
    usesSignIn: (providerId) => providerId === "openai" && usesChatGPT(),
    apiKey,
  });
  const models = createModels({
    credentials,
    authContext: { env: async () => undefined, fileExists: async () => false },
  });

  return {
    models,
    usesChatGPT,
    isSignedIn: async () => (await credentials.list()).some(({ providerId }) => providerId === "openai"),
    configure(config) {
      current = config;
      const providers = [...configuredProviders(config), ...fixedProviders];
      const wanted = new Set(providers.map((provider) => provider.id));
      for (const { id } of models.getProviders()) if (!wanted.has(id)) models.deleteProvider(id);
      for (const provider of providers) models.setProvider(provider);
    },
    isPriceKnown(reference) {
      const { provider, modelId } = splitReference(reference);
      const compatible = current?.providers.compatible[provider];
      if (compatible) return compatible.models.find((model) => model.id === modelId)?.price !== undefined;
      if (provider === "openai" && usesChatGPT()) return false;
      if (provider === "anthropic" && isClaudeSubscriptionToken(apiKey(provider))) return false;
      const cost = models.getModel(provider, modelId)?.cost;
      return cost !== undefined && cost.input + cost.output > 0;
    },
  };
}
