import { ORCHESTRATOR_ID } from "../shared/app.ts";
import type { App } from "./app.ts";
import type { AgentConfig } from "./config/schema.ts";
import type { ConfigStore } from "./config/store.ts";
import { UserError } from "./errors.ts";

const NO_MODEL = "none/none";

type Config = Pick<ConfigStore, "global" | "agents">;

export const defaultModel = ({ global, agents }: Config): string | undefined =>
  global.default_model ?? agents.get(ORCHESTRATOR_ID)?.model;

export const modelOf = (config: Config, { model }: Pick<AgentConfig, "model">): string =>
  model ?? defaultModel(config) ?? NO_MODEL;

export function requireModel(app: App, model: string | null | undefined) {
  if (model && !app.runtime.hasModel(model)) throw new UserError(`The model ${model} is not available`);
}
