import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { after, before, type TestContext } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { confinementFlags } from "../../src/server/containers/flags.ts";
import { docker, quietly } from "./docker.ts";

export type Result = {
  content: { type: string; text?: string; resource?: { uri: string; blob: string } }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
};
type Options = { volume?: string; network?: string; flags?: string[]; onEvent?: (event: unknown) => void };
type Meta = Record<string, unknown>;

const LIMITS = { memory: "1g", cpus: 2, processes: 256 };
const MAX_MESSAGE_BYTES = 20 * 1024 * 1024;

export function pluginHarness(id: string) {
  const folder = resolve(import.meta.dirname, `../../plugins/${id}/dist`);
  const volumes = new Set<string>();

  before(() => assert.ok(existsSync(folder), "Run `npm run build:plugins` first"));
  after(() => volumes.forEach((volume) => quietly(() => docker("volume", "rm", "--force", volume))));

  const newVolume = (): string => {
    const volume = `ritma-test-${id}-${process.pid}-${volumes.size}`;
    volumes.add(volume);
    docker(
      "run",
      "--rm",
      "--user",
      "0",
      "--network",
      "none",
      "--volume",
      `${volume}:/data`,
      "ritma-agent",
      "chown",
      "1000:1000",
      "/data",
    );
    return volume;
  };

  const inVolume = (volume: string, ...command: string[]): string =>
    docker("run", "--rm", "--network", "none", "--volume", `${volume}:/data`, "ritma-agent", ...command);

  const start = async (
    t: TestContext,
    { volume = newVolume(), network = "none", flags = [], onEvent }: Options = {},
  ) => {
    const args = [
      "run",
      "--rm",
      "--interactive",
      ...confinementFlags("test", LIMITS, network),
      ...flags,
      "--volume",
      `${volume}:/data`,
      "--volume",
      `${folder}:/plugin:ro`,
      "--workdir",
      "/plugin",
      "ritma-agent",
      "node",
      "server/index.mjs",
    ];
    const client = new Client({ name: "test", version: "1.0.0" });
    client.fallbackNotificationHandler = async ({ params }) => onEvent?.(params);
    await client.connect(new StdioClientTransport({ command: "docker", args, maxBufferSize: MAX_MESSAGE_BYTES }));
    const close = () => client.close();
    t.after(close);
    const call = async (name: string, input: object, meta?: Meta) =>
      (await client.callTool({ name, arguments: { ...input }, ...(meta ? { _meta: meta } : {}) })) as Result;
    const succeed = async (name: string, input: object, meta?: Meta) => {
      const result = await call(name, input, meta);
      assert.ok(!result.isError, `${name}: ${result.content[0]?.text}`);
      return result;
    };
    return {
      volume,
      client,
      call,
      close,
      inVolume: (...command: string[]) => inVolume(volume, ...command),
      text: async (name: string, input: object, meta?: Meta) =>
        (await succeed(name, input, meta)).content[0]?.text ?? "",
      screen: async <Data>(name: string, input: object) => (await succeed(name, input)).structuredContent as Data,
      failure: async (name: string, input: object, meta?: Meta) => {
        const result = await call(name, input, meta);
        assert.equal(result.isError, true, `${name} should fail`);
        return result.content[0]?.text ?? "";
      },
    };
  };
  return { newVolume, inVolume, start };
}

export type PluginServer = Awaited<ReturnType<ReturnType<typeof pluginHarness>["start"]>>;
