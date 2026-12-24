import type { App } from "./app.ts";
import { providerKeyVariable } from "./config/providerKey.ts";
import { ownersOf, type ServerSource, sourcesOf } from "./mcp/sources.ts";
import { secretNamesOf } from "./mcp/transport.ts";

type RequiredSecret = { name: string; usedBy: string; inUse: boolean };

function providerSecrets(app: App): RequiredSecret[] {
  const { providers, web_search: search } = app.config.global;
  const entries: [string | undefined, string][] = [
    [providerKeyVariable(providers, "anthropic"), "Anthropic"],
    [providerKeyVariable(providers, "openai"), "OpenAI"],
    ...Object.keys(providers.compatible).map((id): [string | undefined, string] => [
      providerKeyVariable(providers, id),
      id,
    ]),
    [search?.api_key_env, "Web search"],
  ];
  return entries.flatMap(([name, usedBy]) => (name === undefined ? [] : [{ name, usedBy, inUse: true }]));
}

function serverSecrets(app: App, source: ServerSource): RequiredSecret[] {
  const inUse = ownersOf(app.config, source).length > 0;
  const usedBy = `${source.kind === "plugin" ? "Plugin" : "Connector"} ${source.name}`;
  return secretNamesOf(source.server).map((name) => ({ name, usedBy, inUse }));
}

export function requiredSecrets(app: App): RequiredSecret[] {
  return [...providerSecrets(app), ...sourcesOf(app.config).flatMap((source) => serverSecrets(app, source))];
}
