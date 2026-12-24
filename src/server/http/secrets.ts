import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { SecretState } from "../../shared/types.ts";
import type { App } from "../app.ts";
import { UserError } from "../errors.ts";
import { requiredSecrets } from "../requiredSecrets.ts";

const params = z.object({ name: z.string() });
const body = z.object({
  value: z
    .string()
    .trim()
    .min(1, "Enter a value")
    .regex(/^[^\p{Cc}'"`\\]+$/u, "The value contains a line break, a quote or a backslash"),
});

function describeSecrets(app: App): SecretState[] {
  const usedBy = new Map<string, Set<string>>();
  for (const { name, usedBy: user } of requiredSecrets(app))
    usedBy.set(name, (usedBy.get(name) ?? new Set()).add(user));
  return [...usedBy].map(([name, users]) => ({ name, isSet: app.secrets.get(name) !== undefined, usedBy: [...users] }));
}

export function registerSecrets(server: FastifyInstance, app: App) {
  server.get("/api/secrets", async () => describeSecrets(app));

  server.put("/api/secrets/:name", async (request) => {
    const { name } = params.parse(request.params);
    if (name === "APP_PASSWORD" || !requiredSecrets(app).some((secret) => secret.name === name))
      throw new UserError("The configuration does not use this name");
    app.secrets.set(name, body.parse(request.body).value);
    await app.config.reload();
    return { ok: true };
  });
}
