import { matcherOf } from "../../shared/search.ts";
import type { FinderGroup } from "../ui/FinderDialog.tsx";
import type { ProviderModels } from "./providerModels.ts";

export type Fallback = { label: string; model?: string | null };
export type ModelChoice = { key: string; model: string | null; label: string; detail?: string | null };

export const choiceKey = (model: string | null) => (model === null ? "model-fallback" : `model-${model}`);

export const isOffered = (providers: ProviderModels[], model: string) =>
  providers.some(({ models }) => models.includes(model));

export function modelChoices(
  query: string,
  { value, fallback, providers }: { value: string | null; fallback: Fallback; providers: ProviderModels[] },
): FinderGroup<ModelChoice>[] {
  const matches = matcherOf(query);
  const unavailable = value !== null && !isOffered(providers, value) ? [value] : [];
  const toChoice = (model: string, label: string): ModelChoice => ({ key: choiceKey(model), model, label });
  return [
    {
      title: "",
      items: matches(fallback.label)
        ? [{ key: choiceKey(null), model: null, label: fallback.label, detail: fallback.model }]
        : [],
    },
    { title: "Not available", items: unavailable.filter(matches).map((model) => toChoice(model, model)) },
    ...providers.map(({ provider, models }) => ({
      title: provider,
      items: models
        .filter((model) => matches(`${provider} ${model}`))
        .map((model) => toChoice(model, model.slice(model.indexOf("/") + 1))),
    })),
  ];
}
