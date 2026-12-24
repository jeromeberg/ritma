import type { Document } from "yaml";
import { GLOBAL_FILE } from "../shared/configFiles.ts";
import type { Connection, Connections, EndpointModel } from "../shared/types.ts";
import type { App } from "./app.ts";
import { isClaudeSubscriptionToken } from "./config/claudeSubscription.ts";
import { editYaml, setValue } from "./config/editYaml.ts";
import { providerKeyVariable } from "./config/providerKey.ts";
import { UserError } from "./errors.ts";

export type NewEndpoint = { id: string; url: string; models: string[]; key: string | undefined };

const BUILT_IN = ["anthropic", "openai", "tavily"];

const defaultVariable = (id: string) => `${id.toUpperCase().replaceAll("-", "_")}_API_KEY`;

function pathOf(id: string): string[] {
  if (id === "tavily") return ["web_search"];
  return BUILT_IN.includes(id) ? ["providers", id] : ["providers", "compatible", id];
}

function keyVariable(app: App, id: string): string | undefined {
  const { providers, web_search: search } = app.config.global;
  return id === "tavily" ? search?.api_key_env : providerKeyVariable(providers, id);
}

function usesClaudeSubscription(app: App): boolean {
  const variable = keyVariable(app, "anthropic");
  return variable !== undefined && isClaudeSubscriptionToken(app.secrets.get(variable));
}

function describeConnection(app: App, id: string, connected: boolean): Connection {
  const variable = keyVariable(app, id);
  return {
    id,
    connected,
    needsKey: variable !== undefined,
    hasKey: variable !== undefined && app.secrets.get(variable) !== undefined,
    models: app.runtime.modelNames(id),
  };
}

export function describeConnections(app: App): Connections {
  const { providers, web_search: search } = app.config.global;
  return {
    anthropic: {
      ...describeConnection(app, "anthropic", providers.anthropic !== undefined),
      usesSubscription: usesClaudeSubscription(app),
    },
    openai: {
      ...describeConnection(app, "openai", providers.openai !== undefined),
      usesChatGPT: providers.openai?.auth === "chatgpt",
    },
    tavily: describeConnection(app, "tavily", search !== undefined),
    endpoints: Object.entries(providers.compatible).map(([id, { base_url: url, models: settings }]) => ({
      ...describeConnection(app, id, true),
      url,
      settings,
    })),
  };
}

const editDocument = (app: App, change: (document: Document) => void): Promise<void> =>
  app.config.editGlobalFile(editYaml(GLOBAL_FILE, change));

async function leaveChatGPT(app: App, id: string) {
  if (id === "openai" && app.config.global.providers.openai?.auth === "chatgpt") await app.runtime.signIn.signOut();
}

function connectionSettings(id: string, variable: string): object {
  if (id === "tavily") return { backend: "tavily", api_key_env: variable };
  return id === "openai" ? { auth: "api_key", api_key_env: variable } : { api_key_env: variable };
}

async function storeKey(app: App, variable: string, key: string) {
  app.secrets.set(variable, key);
  await app.config.reload();
}

export async function setKey(app: App, id: string, key: string) {
  const isEndpoint = !BUILT_IN.includes(id);
  if (isEndpoint && !app.config.global.providers.compatible[id]) throw new UserError("This provider does not exist");
  const variable = keyVariable(app, id) ?? defaultVariable(id);
  if (keyVariable(app, id) === undefined) {
    await leaveChatGPT(app, id);
    await editDocument(app, (document) => {
      if (isEndpoint) document.setIn([...pathOf(id), "api_key_env"], variable);
      else document.setIn(pathOf(id), document.createNode(connectionSettings(id, variable)));
    });
  }
  await storeKey(app, variable, key);
}

export async function addEndpoint(app: App, { id, url, models, key }: NewEndpoint) {
  if (BUILT_IN.includes(id) || app.config.global.providers.compatible[id])
    throw new UserError(`The name ${id} is already used`);
  const variable = key === undefined ? {} : { api_key_env: defaultVariable(id) };
  const settings = { base_url: url, ...variable, models: models.map((model) => ({ id: model })) };
  await editDocument(app, (document) => document.setIn(pathOf(id), document.createNode(settings)));
  if (key !== undefined) await storeKey(app, defaultVariable(id), key);
}

export async function setEndpointModels(app: App, id: string, models: EndpointModel[]) {
  if (!app.config.global.providers.compatible[id]) throw new UserError("This provider does not exist");
  await editDocument(app, (document) => setValue(document, [...pathOf(id), "models"], models));
}

export async function useChatGPT(app: App) {
  const variable = keyVariable(app, "openai");
  await editDocument(app, (document) => document.setIn(pathOf("openai"), document.createNode({ auth: "chatgpt" })));
  await forgetUnusedKey(app, variable);
}

async function forgetUnusedKey(app: App, variable: string | undefined) {
  if (!variable || !app.secrets.get(variable)) return;
  const stillUsed = JSON.stringify([
    app.config.global,
    ...app.config.agents.values(),
    ...[...app.config.plugins.values()].map(({ manifest }) => manifest),
  ]).includes(`"${variable}"`);
  if (!stillUsed) await storeKey(app, variable, "");
}

export async function removeConnection(app: App, id: string) {
  const variable = keyVariable(app, id);
  await leaveChatGPT(app, id);
  await editDocument(app, (document) => void document.deleteIn(pathOf(id)));
  await forgetUnusedKey(app, variable);
}
