import { spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/chord/context";
import type { FauxResponseStep } from "@earendil-works/pi-ai";
import { createModels } from "@earendil-works/pi-ai/models";
import { fauxAssistantMessage, fauxProvider, fauxToolCall } from "@earendil-works/pi-ai/providers/faux";
import { createRegistry, defineExtension, defineTool, Harness } from "@earendil-works/pi-durable";
import { openNodeSqliteStorage } from "@earendil-works/pi-durable/storage/sqlite/node";
import { obj, str } from "@earendil-works/pi-schema";

const STEPS = 8;
const AGENTS = ["coder", "research"];

function appendRecord(directory: string, record: object) {
  appendFileSync(join(directory, "calls.jsonl"), `${JSON.stringify(record)}\n`);
}

function readRecords(directory: string): { event: string; callId?: string; thread?: string }[] {
  const path = join(directory, "calls.jsonl");
  if (!existsSync(path)) return [];
  return readFileSync(path, "utf8")
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

const scriptedReply: FauxResponseStep = (request) => {
  const firstUser = request.messages.find((message) => message.role === "user");
  if (!JSON.stringify(firstUser).includes("work")) return fauxAssistantMessage("Hello, my thread is still working.");
  const finishedSteps = request.messages.filter((message) => message.role === "toolResult").length;
  if (finishedSteps >= STEPS) return fauxAssistantMessage("All steps done.");
  return fauxAssistantMessage([fauxToolCall("step", { label: `step ${finishedSteps + 1}` })], {
    stopReason: "toolUse",
  });
};

function createStepTool(directory: string) {
  return defineTool({
    name: "step",
    description: "Do one step",
    parameters: obj({ label: str() }),
    execute: async (args, api) => {
      const thread = String(api.conversationId);
      appendRecord(directory, { event: "start", callId: api.callId, thread });
      await sleep(60);
      appendRecord(directory, { event: "end", callId: api.callId, thread });
      return { output: [{ type: "text", text: `${args.label} ok` }] };
    },
  });
}

async function openHarness(directory: string) {
  const faux = fauxProvider({ tokensPerSecond: 200 });
  faux.setResponses(Array.from({ length: 500 }, () => scriptedReply));
  const models = createModels();
  models.setProvider(faux.provider);
  const registry = createRegistry();
  registry.install(defineExtension({ name: "steps", tools: [createStepTool(directory)] }));
  const storage = await openNodeSqliteStorage(join(directory, "pi.sqlite"));
  return Harness.open(storage, { models, registry, settings: { retry: { baseDelayMs: 20 } } }, context);
}

async function startAgents(harness: Harness, directory: string) {
  const agent = { model: { provider: "faux", modelId: "faux-1" } };
  const threads = [];
  for (const name of AGENTS) {
    const chat = await harness.createConversation({ ownership: { kind: "ownerless" }, agent }, context);
    const thread = await harness.createConversation({ ownership: { kind: "ownerless" }, agent }, context);
    threads.push({ name, chat: chat.id, thread: thread.id });
  }
  writeFileSync(join(directory, "agents.json"), JSON.stringify(threads));
}

async function runWorker(directory: string) {
  const harness = await openHarness(directory);
  if (!existsSync(join(directory, "agents.json"))) await startAgents(harness, directory);
  const agents = JSON.parse(readFileSync(join(directory, "agents.json"), "utf8"));
  const waits = agents.map(async ({ name, chat, thread }: { name: string; chat: never; thread: never }) => {
    const work = await (await harness.conversation(thread, context))!.submit(
      { type: "input", content: "work", requestId: `work-${name}` },
      context,
    );
    const hello = await (await harness.conversation(chat, context))!.submit(
      { type: "input", content: "hello", requestId: `hello-${name}` },
      context,
    );
    await hello.wait(context);
    const settled = await work.wait(context);
    appendRecord(directory, { event: `settled:${settled.status}`, thread: String(thread) });
  });
  await Promise.all(waits);
  await harness.close(context);
}

function runUntilKilled(directory: string, killAfterMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const worker = spawn(process.execPath, [fileURLToPath(import.meta.url), directory], {
      stdio: ["ignore", "ignore", "inherit"],
    });
    const timer = setTimeout(() => worker.kill("SIGKILL"), killAfterMs);
    worker.on("exit", (code) => {
      clearTimeout(timer);
      resolve(code === 0);
    });
  });
}

function report(directory: string, kills: number): boolean {
  const records = readRecords(directory);
  const starts = records.filter((record) => record.event === "start").map((record) => record.callId);
  const ends = records.filter((record) => record.event === "end");
  const settled = new Set(records.filter((record) => record.event === "settled:done").map((record) => record.thread))
    .size;
  const repeated = starts.length - new Set(starts).size;
  const passed = repeated === 0 && settled === AGENTS.length;
  console.log(
    `kills=${kills} calls=${starts.length} completed=${ends.length} cut_off=${starts.length - ends.length} repeated=${repeated} threads_finished=${settled} ${passed ? "PASS" : "FAIL"}`,
  );
  return passed;
}

async function runRound(): Promise<boolean> {
  const directory = mkdtempSync(join(tmpdir(), "ritma-spike-"));
  let kills = 0;
  while (!(await runUntilKilled(directory, kills < 6 ? 350 + Math.random() * 500 : 60_000))) kills++;
  return report(directory, kills);
}

const workerDirectory = process.argv[2];
if (workerDirectory) {
  await runWorker(workerDirectory);
} else {
  const results = [];
  for (let round = 0; round < 10; round++) results.push(await runRound());
  process.exitCode = results.every(Boolean) ? 0 : 1;
}
