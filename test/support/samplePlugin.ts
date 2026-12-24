import type { TestPlugin } from "./app.ts";
import { docker, quietly } from "./docker.ts";

const SERVER = `
import { execSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";

const object = (properties = {}) => ({ type: "object", properties });
const text = { type: "string" };
const tools = {
  run: { inputSchema: object({ command: text }), work: ({ command }) => execSync("{ " + command + "\\n} 2>&1 || true", { encoding: "utf8", shell: "/bin/bash", maxBuffer: 1e8 }) },
  write: { inputSchema: object({ text }), work: ({ text }) => (writeFileSync("/data/note", text), "written") },
  read: { inputSchema: object(), annotations: { readOnlyHint: true }, work: () => (existsSync("/data/note") ? readFileSync("/data/note", "utf8") : "empty") },
  fail: { inputSchema: object(), work: () => { throw new Error("it broke"); } },
  ring: { inputSchema: object({ event: text, agents: { type: "array", items: text } }), work: (params) => (console.log(JSON.stringify({ jsonrpc: "2.0", method: "ritma/event", params })), "rang") },
  caller: { inputSchema: object(), annotations: { readOnlyHint: true }, work: (_args, meta) => "called by " + (meta?.["ritma/agent"] ?? "the page") },
  screen_only: { inputSchema: object(), _meta: { ui: { visibility: ["app"] } }, work: () => "for the screen" },
  agent_only: { inputSchema: object(), _meta: { ui: { visibility: ["model"] } }, work: () => "for agents" },
  measure: { inputSchema: object({ file: { type: "object", description: "The file" } }), _meta: { "ritma/files": ["file"] }, work: ({ file }) => file.name + " " + Buffer.from(file.data, "base64").toString("utf8") },
  export: { inputSchema: object(), work: () => [{ type: "resource", resource: { uri: "file:///out/..%2Fresult.txt", mimeType: "text/plain", blob: Buffer.from("exported").toString("base64") } }] },
};
const list = Object.entries(tools).map(([name, { work, ...tool }]) => ({ name, description: name, ...tool }));

function call({ name, arguments: args = {}, _meta }) {
  try {
    const result = tools[name].work(args, _meta);
    return { content: typeof result === "string" ? [{ type: "text", text: result }] : result };
  } catch (error) {
    return { content: [{ type: "text", text: error.message }], isError: true };
  }
}

const answers = {
  initialize: ({ protocolVersion }) => ({ protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "sample", version: "1" } }),
  "tools/list": () => ({ tools: list }),
  "tools/call": call,
};
createInterface({ input: process.stdin }).on("line", (line) => {
  const { id, method, params } = JSON.parse(line);
  if (answers[method]) console.log(JSON.stringify({ jsonrpc: "2.0", id, result: answers[method](params) }));
});
`;

export const VIEW = "<!doctype html><title>Sample</title><script>1</script>";

export const samplePlugin = ({
  server = {},
  files = {},
  ...manifest
}: TestPlugin & { server?: object } = {}): TestPlugin => ({
  server: { type: "local", command: "node", args: ["server/index.mjs"], ...server },
  ...manifest,
  files: { "server/index.mjs": SERVER, ...files },
});

export function removePlugins(instance: string, pluginIds: string[]) {
  for (const id of pluginIds) {
    quietly(() => docker("volume", "rm", "--force", `ritma-${instance}-plugin_${id}_data`));
    for (const owner of [id, `${id}_trial`]) {
      quietly(() =>
        docker(
          "rmi",
          "--force",
          ...docker(
            "image",
            "ls",
            "--filter",
            `reference=ritma-plugin:${instance}-${owner}.*`,
            "--format",
            "{{.Repository}}:{{.Tag}}",
          ).split("\n"),
        ),
      );
    }
  }
}
