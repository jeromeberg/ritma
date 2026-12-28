import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { AgentSettings } from "../../shared/agents.ts";
import type { App } from "../app.ts";
import type { AgentConfig } from "../config/schema.ts";
import { setValues } from "../config/editYaml.ts";
import { appendText } from "../config/textEdit.ts";
import { knownAgent } from "./knownAgent.ts";

const FIELDS = [
  "name",
  "description",
  "avatar",
  "color",
  "model",
  "thinking",
  "tools",
  "network",
  "computer",
  "desktop",
  "permissions",
  "budget",
] as const satisfies (keyof AgentSettings)[];
const changes = z.partialRecord(z.enum(FIELDS), z.json());
const memory = z.object({ text: z.string().trim().min(1, "Write what to remember") });

function settingsOf(agent: AgentConfig): AgentSettings {
  return Object.fromEntries(FIELDS.map((field) => [field, agent[field] ?? null])) as AgentSettings;
}

export function registerAgentSettings(server: FastifyInstance, app: App) {
  server.get("/api/agents/:id/settings", async (request) => settingsOf(knownAgent(app, request.params)));

  server.patch("/api/agents/:id/settings", async (request) => {
    const { id } = knownAgent(app, request.params);
    await app.config.editFile(id, "agent.yaml", setValues("agent.yaml", changes.parse(request.body)), "user");
    return settingsOf(knownAgent(app, request.params));
  });

  server.post("/api/agents/:id/memory", async (request) => {
    const { id } = knownAgent(app, request.params);
    const line = memory.parse(request.body).text.replace(/\s*\n\s*/g, " ");
    await app.config.editFile(id, "memory.md", (current) => appendText(current, `- ${line}\n`), "user");
    return { ok: true };
  });
}
