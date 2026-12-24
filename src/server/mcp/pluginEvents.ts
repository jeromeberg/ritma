import { z } from "zod";

export const pluginEventNotification = z.object({
  method: z.literal("ritma/event"),
  params: z.object({ event: z.string().min(1).max(100), agents: z.array(z.string().max(100)).max(1_000).optional() }),
});

export type PluginEvent = z.infer<typeof pluginEventNotification>["params"];
