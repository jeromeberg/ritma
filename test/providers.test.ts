import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { configSchema } from "../src/server/config/schema.ts";
import { createProviderCatalog } from "../src/server/runtime/providers.ts";
import { sendMessage } from "../src/server/threads/control.ts";
import { chatOf, createDataDirectory, openTestApp, textsOf, until } from "./support/app.ts";
import { startEndpoint } from "./support/endpoint.ts";

test("an OpenAI-compatible endpoint receives the key, the prompt and the memory", async (t) => {
  const endpoint = await startEndpoint(t, () => ({ text: "Bonjour" }));
  const directory = createDataDirectory(t, {
    config: { providers: { compatible: { local: { ...endpoint.provider, api_key_env: "LOCAL_KEY" } } } },
    secrets: { LOCAL_KEY: "local-key" },
    agents: { coder: { model: "local/small", prompt: "You speak French.", memory: "Likes tea." } },
  });
  const { app } = await openTestApp(t, directory, () => ({}));
  const chat = chatOf(app, "coder");
  await sendMessage(app, chat.id, "hello");
  await until("it answers", async () => (await textsOf(app, chat.id)).includes("Bonjour"));

  const [request] = endpoint.requests;
  assert.equal(request?.authorization, "Bearer local-key");
  assert.equal(request?.body.model, "small");
  assert.match(request!.body.messages[0]!.content, /You speak French\.[\s\S]*Likes tea\./);
  const { conversationId } = app.store.threads.get(chat.id)!;
  assert.equal((await app.runtime.inspect(conversationId!)).systemPrompt, request!.body.messages[0]!.content);
  await until(
    "the cost is known",
    () => app.store.usage.ofThread(chat.id).dollars > 0 && !app.store.usage.ofThread(chat.id).hasUnknown,
  );
});

test("a Claude subscription token is sent as a bearer token and has no known price", async (t) => {
  const model = "claude-haiku-5-5";
  let key = "sk-ant-api03-key";
  const catalog = createProviderCatalog(
    join(createDataDirectory(t, { agents: {} }), "credentials.json"),
    { get: () => key, set: () => undefined },
    [],
  );
  catalog.configure(configSchema.parse({ providers: { anthropic: { api_key_env: "CLAUDE_KEY" } } }));
  assert.equal(catalog.isPriceKnown(`anthropic/${model}`), true);
  key = "sk-ant-oat01-token";
  assert.equal(catalog.isPriceKnown(`anthropic/${model}`), false);

  const sent: Headers[] = [];
  t.mock.method(globalThis, "fetch", async (_url: unknown, options: RequestInit) => {
    sent.push(new Headers(options.headers));
    return new Response("{}", { status: 400 });
  });
  await catalog.models.completeSimple(catalog.models.getModel("anthropic", model)!, {
    messages: [{ role: "user", content: "hello", timestamp: 0 }],
  });
  assert.equal(sent[0]?.get("authorization"), `Bearer ${key}`);
  assert.equal(sent[0]?.get("x-api-key"), null);
});
