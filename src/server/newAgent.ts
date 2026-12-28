import { stringify } from "yaml";
import { z } from "zod";
import { AGENT_AVATARS, AGENT_COLORS, AGENT_TOOLS } from "../shared/agents.ts";
import type { App } from "./app.ts";
import { agentIdentifier, modelReference } from "./config/schema.ts";
import { UserError } from "./errors.ts";
import { requireModel } from "./models.ts";
import { slugFrom } from "../shared/slug.ts";
import { chatOrigin } from "./threads/create.ts";

export const newAgentSchema = z.object({
  name: z.string().trim().min(1, "Give the agent a name").max(60),
  description: z.string().trim().max(300).default(""),
  avatar: z.enum(AGENT_AVATARS).default("bob"),
  color: z.enum(AGENT_COLORS).default("blue"),
  model: z
    .string()
    .trim()
    .pipe(modelReference)
    .optional()
    .describe("Written as provider/model. Without it, the agent uses the default model"),
  tools: z.array(z.enum(AGENT_TOOLS)).default([]),
  network: z.boolean().optional(),
  computer: z.boolean().optional(),
  desktop: z.boolean().optional().describe("Needs computer: true"),
  prompt: z.string().trim().default(""),
});

export type NewAgent = z.infer<typeof newAgentSchema>;

function idFrom(name: string): string {
  const id = slugFrom(name);
  if (!agentIdentifier.safeParse(id).success)
    throw new UserError("Use a name with at least one letter from a to z or a digit");
  return id;
}

export async function createAgent(
  app: App,
  { prompt, ...settings }: NewAgent,
  author = "user",
): Promise<{ id: string; chatId: string }> {
  const id = idFrom(settings.name);
  if (app.store.threads.byOrigin(chatOrigin(id)))
    throw new UserError(`The id ${id} belongs to an agent you have or had. Choose another name.`);
  requireModel(app, settings.model);
  await app.config.createAgent(
    id,
    new Map([
      ["agent.yaml", stringify(settings)],
      ["prompt.md", prompt && `${prompt}\n`],
      ["memory.md", ""],
    ]),
    author,
  );
  return { id, chatId: app.store.threads.byOrigin(chatOrigin(id))!.id };
}
