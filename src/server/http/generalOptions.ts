import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { GeneralOptions } from "../../shared/types.ts";
import type { App } from "../app.ts";
import { setValues } from "../config/editYaml.ts";
import { GLOBAL_FILE } from "../../shared/configFiles.ts";

const changes = z.partialRecord(
  z.enum(["timezone", "night_window", "default_model", "temporary_chats", "limits"]),
  z.json(),
);

function optionsOf(app: App): GeneralOptions {
  const { timezone, night_window, default_model = null, temporary_chats, limits } = app.config.global;
  return { timezone, night_window, default_model, temporary_chats, limits };
}

export function registerGeneralOptions(server: FastifyInstance, app: App) {
  server.get("/api/config/options", async () => optionsOf(app));

  server.patch("/api/config/options", async (request) => {
    await app.config.editGlobalFile(setValues(GLOBAL_FILE, changes.parse(request.body)));
    return optionsOf(app);
  });
}
