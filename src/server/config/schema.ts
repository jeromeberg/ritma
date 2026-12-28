import { Cron } from "croner";
import { z } from "zod";
import { AGENT_AVATARS, AGENT_COLORS, AGENT_TOOLS, PERMISSIONS, THINKING_LEVELS } from "../../shared/agents.ts";
import { connectorsSchema } from "./connectors.ts";
import { environmentName, serverIdentifier } from "./names.ts";

const identifier = z.string().regex(/^[a-z0-9][a-z0-9-]{0,29}$/, "use lowercase letters, digits and dashes");
const positive = z.number().positive();
const count = z.number().int().positive();

export const modelReference = z.string().regex(/^[^/\s]+\/\S+$/, "write it as provider/model");

export const compatibleModel = z.strictObject({
  id: z.string().min(1),
  context_window: count.default(32_768),
  max_tokens: count.default(8_192),
  reasoning: z.boolean().default(false),
  images: z.boolean().default(false),
  price: z.strictObject({ input: z.number().min(0), output: z.number().min(0) }).optional(),
});

const compatibleProvider = z.strictObject({
  base_url: z.url(),
  api_key_env: environmentName.optional(),
  models: z.array(compatibleModel).min(1),
});

const openaiProvider = z.discriminatedUnion("auth", [
  z.strictObject({ auth: z.literal("api_key"), api_key_env: environmentName }),
  z.strictObject({ auth: z.literal("chatgpt") }),
]);

const providers = z.strictObject({
  anthropic: z.strictObject({ api_key_env: environmentName }).optional(),
  openai: openaiProvider.optional(),
  compatible: z.record(identifier, compatibleProvider).default({}),
});

const containerLimits = z.strictObject({
  memory: z
    .string()
    .regex(/^\d+[mg]$/)
    .default("2g"),
  cpus: positive.default(2),
  processes: count.default(512),
});

const limits = z.strictObject({
  running_threads: count.default(3),
  memory_characters: count.default(8_000),
  container: containerLimits.default(containerLimits.parse({})),
});

const timezone = z
  .string()
  .refine((zone) => Intl.supportedValuesOf("timeZone").includes(zone) || zone === "UTC", "unknown timezone");

export const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "write it as HH:MM");
const nightWindow = z
  .strictObject({ start: clockTime.default("01:00"), end: clockTime.default("07:00") })
  .refine(({ start, end }) => start !== end, "start and end must differ");

export const configSchema = z.strictObject({
  timezone: timezone.default("Europe/Paris"),
  night_window: nightWindow.default(nightWindow.parse({})),
  providers: providers.default(providers.parse({})),
  connectors: connectorsSchema.default({}),
  disabled_plugins: z.array(serverIdentifier).default([]),
  web_search: z.strictObject({ backend: z.literal("tavily"), api_key_env: environmentName }).optional(),
  default_model: modelReference.optional(),
  temporary_chats: z.strictObject({ model: modelReference.optional() }).default({}),
  limits: limits.default(limits.parse({})),
});

const budget = z.strictObject({
  turns_per_run: count.default(50),
  cost_per_thread: positive.default(2),
  cost_per_month: positive.default(30),
});

export const agentSchema = z
  .strictObject({
    name: z.string().min(1),
    description: z.string().default(""),
    avatar: z.enum(AGENT_AVATARS).default("bob"),
    icon: z.string().optional(),
    color: z.enum(AGENT_COLORS).default("slate"),
    model: modelReference.optional(),
    thinking: z.enum(THINKING_LEVELS).default("medium"),
    tools: z.array(z.enum(AGENT_TOOLS)).default([]),
    network: z.boolean().default(false),
    computer: z.boolean().default(false),
    desktop: z.boolean().default(false),
    plugins: z.array(serverIdentifier).default([]),
    connectors: z.array(serverIdentifier).default([]),
    permissions: z.record(z.string(), z.enum(PERMISSIONS)).default({}),
    budget: budget.default(budget.parse({})),
  })
  .refine(({ computer, desktop }) => computer || !desktop, { path: ["desktop"], message: "needs computer: true" });

function isSchedule(pattern: string): boolean {
  try {
    return new Cron(pattern, { mode: "5-part" }).nextRun() !== null;
  } catch {
    return false;
  }
}

const routine = z
  .strictObject({
    title: z.string().min(1).max(100),
    schedule: z.string().refine(isSchedule, 'write it as five cron fields, for example "0 8 * * 1-5"').optional(),
    on: z
      .string()
      .regex(/^[a-z0-9-]+\/[a-z0-9-]+$/, "write it as plugin/event, for example mail/received")
      .optional(),
    task: z.string().min(1),
    model: modelReference.optional(),
    enabled: z.boolean().default(true),
    report_to_chat: z.boolean().default(false),
  })
  .refine(({ schedule, on }) => (schedule === undefined) !== (on === undefined), {
    path: ["schedule"],
    message: "give either schedule, or on with an event of a plugin",
  });

export const routinesSchema = z.record(identifier, routine);

export const agentIdentifier = identifier;

export type GlobalConfig = z.infer<typeof configSchema>;
export type AgentSettings = z.infer<typeof agentSchema>;
export type Routine = z.infer<typeof routine>;
export type Skill = { description: string; instructions: string };
export type AgentConfig = AgentSettings & {
  id: string;
  prompt: string;
  memory: string;
  routines: Record<string, Routine>;
  skills: Record<string, Skill>;
};
