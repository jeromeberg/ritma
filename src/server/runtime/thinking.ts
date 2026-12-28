import { clampThinkingLevel, getSupportedThinkingLevels } from "@earendil-works/pi-ai/models";
import type { Model } from "@earendil-works/pi-ai";
import { THINKING_LEVELS, type ThinkingChoice, type ThinkingLevel } from "../../shared/agents.ts";

export function thinkingChoice(model: Model<string> | undefined, wanted: ThinkingLevel): ThinkingChoice {
  if (!model) return { level: wanted, levels: [] };
  const supported = getSupportedThinkingLevels(model);
  const used = clampThinkingLevel(model, wanted);
  const levels = THINKING_LEVELS.filter((level) => supported.includes(level));
  return { level: levels.find((level) => level === used) ?? levels.at(-1) ?? "off", levels };
}
