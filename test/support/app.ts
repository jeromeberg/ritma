import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { TestContext } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { stringify } from "yaml";
import { type App, openApp } from "../../src/server/app.ts";
import {
  createScriptedProvider,
  SCRIPTED_MODEL,
  type Script,
  type ScriptedRequest,
} from "../../src/server/runtime/scripted.ts";
import type { StoredThread } from "../../src/server/store/threads.ts";

export type TestAgent = Record<string, unknown> & { prompt?: string; memory?: string };
export type TestPlugin = Record<string, unknown> & { files?: Record<string, string> };
export type TestSetup = {
  plugins?: Record<string, TestPlugin>;
  connectors?: Record<string, object>;
  agents: Record<string, TestAgent>;
  config?: Record<string, unknown>;
  secrets?: Record<string, string>;
};

const closersByDirectory = new Map<string, (() => Promise<void>)[]>();

async function closeAppsIn(directory: string) {
  for (const close of closersByDirectory.get(directory) ?? []) await close();
}

export function writeFiles(directory: string, files: Record<string, string>) {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(directory, path)), { recursive: true });
    writeFileSync(join(directory, path), content);
  }
}

export function agentYaml(settings: Record<string, unknown>): string {
  return stringify({ name: "Test agent", model: SCRIPTED_MODEL, ...settings });
}

export const pluginFiles = (
  id: string,
  { files = {}, ...manifest }: TestPlugin,
  folder = `plugins/${id}`,
): Record<string, string> => ({
  [`${folder}/plugin.yaml`]: stringify({ name: id, version: "1.0.0", author: "Test", page: true, ...manifest }),
  [`${folder}/view.html`]: "<p>",
  ...Object.fromEntries(Object.entries(files).map(([path, content]) => [`${folder}/${path}`, content])),
});

export function createDataDirectory(
  t: TestContext,
  { agents, plugins = {}, connectors = {}, config = {}, secrets = {} }: TestSetup,
): string {
  const directory = mkdtempSync(join(tmpdir(), "ritma-test-"));
  const files: Record<string, string> = {
    "config.yaml": stringify({
      ...config,
      ...(Object.keys(connectors).length > 0
        ? {
            connectors: Object.fromEntries(
              Object.entries(connectors).map(([id, connector]) => [id, { name: id, ...connector }]),
            ),
          }
        : {}),
    }),
    "secrets.env": Object.entries(secrets)
      .map(([name, value]) => `${name}=${value}\n`)
      .join(""),
  };
  for (const [id, { prompt = "", memory = "", ...settings }] of Object.entries(agents)) {
    files[`agents/${id}/agent.yaml`] = agentYaml(settings);
    files[`agents/${id}/prompt.md`] = prompt;
    files[`agents/${id}/memory.md`] = memory;
  }
  for (const [id, plugin] of Object.entries(plugins)) Object.assign(files, pluginFiles(id, plugin));
  writeFiles(directory, files);
  t.after(async () => {
    await closeAppsIn(directory);
    rmSync(directory, { recursive: true, force: true });
  });
  return directory;
}

export async function openTestApp(
  t: TestContext,
  dataDirectory: string,
  script: Script,
  options: { now?: () => number; tokensPerSecond?: number; bundledPluginsDirectory?: string } = {},
) {
  const app = await openApp({
    dataDirectory,
    now: options.now,
    bundledPluginsDirectory: options.bundledPluginsDirectory ?? join(dataDirectory, "no-bundled-plugins"),
    extraProviders: [createScriptedProvider(script, options.tokensPerSecond)],
  });
  let open = true;
  const close = async () => {
    if (open) await app.close();
    open = false;
  };
  t.after(close);
  closersByDirectory.set(dataDirectory, [...(closersByDirectory.get(dataDirectory) ?? []), close]);
  return { app, close };
}

export async function until<T>(
  description: string,
  check: () => T | undefined | null | false | Promise<T | undefined | null | false>,
  limitMs = 15_000,
): Promise<T> {
  const deadline = Date.now() + limitMs;
  while (Date.now() < deadline) {
    const value = await check();
    if (value) return value;
    await sleep(15);
  }
  throw new Error(`Timed out waiting until ${description}`);
}

export function chatOf(app: App, agentId: string): StoredThread {
  return app.store.threads.byOrigin(`chat:${agentId}`)!;
}

export async function textsOf(app: App, threadId: string): Promise<string[]> {
  const { conversationId } = app.store.threads.get(threadId)!;
  if (conversationId === null) return [];
  const { messages } = await app.runtime.messagesBefore(conversationId, undefined);
  return messages.flatMap((message) => ("text" in message ? [message.text] : []));
}

export const lastMessage = (request: ScriptedRequest) => request.messages.at(-1)!;
export const isWorkThread = (request: ScriptedRequest) => request.tools.includes("finish_thread");
export const toolResults = (request: ScriptedRequest) =>
  request.messages.filter((message) => message.role === "toolResult");
export const finishCall = (result = "ok") => ({
  calls: [{ name: "finish_thread", arguments: { outcome: "succeeded", done: "the work", result } }],
});
