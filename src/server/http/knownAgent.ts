import { z } from "zod";
import type { App } from "../app.ts";
import type { AgentConfig } from "../config/schema.ts";
import { UserError } from "../errors.ts";

const params = z.object({ id: z.string() });

export function knownAgent(app: App, routeParams: unknown): AgentConfig {
  const { id } = params.parse(routeParams);
  const agent = app.config.agents.get(id);
  if (!agent) throw new UserError("This agent does not exist");
  return agent;
}
