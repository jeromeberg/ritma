import type { App } from "./app.ts";
import { UserError } from "./errors.ts";

export function requireModel(app: App, model: string | null | undefined) {
  if (model && !app.runtime.hasModel(model)) throw new UserError(`The model ${model} is not available`);
}
