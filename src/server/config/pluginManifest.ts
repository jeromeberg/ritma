import { z } from "zod";
import type { PluginManifest } from "../../shared/plugins.ts";
import { aboutFields, localServer } from "./serverSettings.ts";

const VERSION = /^(0|[1-9]\d{0,5})(\.(0|[1-9]\d{0,5})){2}$/;
const VERSION_HINT = "write three numbers, for example 1.0.0";

export const pluginManifestSchema = (pluginId: string): z.ZodType<PluginManifest> =>
  z
    .strictObject({
      ...aboutFields,
      version: z.string(VERSION_HINT).regex(VERSION, VERSION_HINT).optional(),
      author: z.string().trim().min(1).max(60).optional(),
      website: z
        .url({ protocol: /^https$/, error: "write an address that starts with https://" })
        .max(300)
        .optional(),
      server: localServer("plugin", pluginId).optional(),
      data: z.boolean().default(false),
      page: z.boolean().default(false),
      opens: z
        .array(z.string().regex(/^[a-z0-9]{1,16}$/, "write an extension in lowercase, without the dot"))
        .default([]),
      confirm: z.array(z.string().min(1)).default([]),
      events: z
        .array(z.string().regex(/^[a-z0-9][a-z0-9-]{0,29}$/, "use lowercase letters, digits and dashes"))
        .default([]),
    })
    .refine(({ data, server }) => !data || server !== undefined, { path: ["data"], message: "needs a server" })
    .refine(({ events, data }) => events.length === 0 || data, {
      path: ["events"],
      message: "needs data: true, so that one server reports each event once",
    })
    .refine(({ page, opens }) => page || opens.length > 0, {
      path: ["page"],
      message: "write page: true, or list in opens the files it can open",
    });
