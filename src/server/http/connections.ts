import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { App } from "../app.ts";
import { compatibleModel } from "../config/schema.ts";
import {
  addEndpoint,
  describeConnections,
  removeConnection,
  setEndpointModels,
  setKey,
  useChatGPT,
} from "../connections.ts";

const key = z
  .string()
  .trim()
  .regex(/^[^\s'"`\\]+$/, "The key contains a space, a quote or a backslash");
const id = z
  .string()
  .regex(/^[a-z][a-z0-9-]{0,29}$/, "Start the name with a letter and use lowercase letters, digits and dashes");
const params = z.object({ id });
const keyBody = z.object({ key });
const endpointBody = z.object({
  id,
  url: z.url({ protocol: /^https?$/ }),
  models: z.array(z.string().min(1)).min(1, "Name at least one model"),
  key: key.optional(),
});

const modelsBody = z.object({ models: z.array(compatibleModel).min(1, "Name at least one model") });

export function registerConnections(server: FastifyInstance, app: App) {
  server.get("/api/connections", async () => describeConnections(app));

  server.put("/api/connections/:id/key", async (request) => {
    await setKey(app, params.parse(request.params).id, keyBody.parse(request.body).key);
    return describeConnections(app);
  });

  server.post("/api/connections/chatgpt", async () => {
    await useChatGPT(app);
    return describeConnections(app);
  });

  server.post("/api/connections/endpoints", async (request) => {
    const { key: newKey, ...endpoint } = endpointBody.parse(request.body);
    await addEndpoint(app, { ...endpoint, key: newKey });
    return describeConnections(app);
  });

  server.put("/api/connections/:id/models", async (request) => {
    await setEndpointModels(app, params.parse(request.params).id, modelsBody.parse(request.body).models);
    return describeConnections(app);
  });

  server.delete("/api/connections/:id", async (request) => {
    await removeConnection(app, params.parse(request.params).id);
    return describeConnections(app);
  });
}
