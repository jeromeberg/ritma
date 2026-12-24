import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import type { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { APP_NAME } from "../../shared/app.ts";

export const AGENT_IMAGE = `${APP_NAME}-agent`;
export const BROWSER_IMAGE = `${APP_NAME}-browser`;
export const COMPUTER_IMAGE = `${APP_NAME}-computer`;

type DockerRun = {
  input?: string | Uint8Array | Readable;
  environment?: Record<string, string>;
  signal?: AbortSignal;
  onOutput?: (text: string) => void;
  timeoutSeconds?: number;
};
export type DockerResult = { code: number; stdout: string; stderr: string };

const MAX_COLLECTED_CHARACTERS = 50_000_000;
const GRACE_SECONDS = 15;

const timeoutOption = (seconds: number | undefined) =>
  seconds === undefined ? {} : { timeout: (seconds + GRACE_SECONDS) * 1_000 };

export function dockerEnvironment(extra: Record<string, string> = {}): Record<string, string> {
  const inherited = ["PATH", "HOME", "DOCKER_HOST", "DOCKER_CONTEXT", "DOCKER_CONFIG", "XDG_RUNTIME_DIR"];
  const base = inherited.flatMap((name) => (process.env[name] === undefined ? [] : [[name, process.env[name]]]));
  return { ...Object.fromEntries(base), ...extra };
}

export function dockerStream(
  args: string[],
  { environment, signal, timeoutSeconds }: Pick<DockerRun, "environment" | "signal" | "timeoutSeconds"> = {},
): ChildProcessWithoutNullStreams {
  return spawn("docker", args, {
    env: dockerEnvironment(environment),
    signal,
    ...timeoutOption(timeoutSeconds),
    stdio: ["pipe", "pipe", "pipe"],
  });
}

function sendInput({ stdin }: ChildProcessWithoutNullStreams, input: DockerRun["input"] = "") {
  stdin.on("error", () => undefined);
  if (typeof input === "string" || input instanceof Uint8Array) stdin.end(input);
  else pipeline(input, stdin).catch(() => stdin.destroy());
}

export function docker(args: string[], { input, onOutput, ...options }: DockerRun = {}): Promise<DockerResult> {
  return new Promise((resolve, reject) => {
    const child = dockerStream(args, options);
    const output = { stdout: "", stderr: "" };
    const collect = (stream: "stdout" | "stderr") => (text: string) => {
      if (onOutput) return onOutput(text);
      output[stream] += text;
      if (output[stream].length > MAX_COLLECTED_CHARACTERS) child.kill();
    };
    child.stdout.setEncoding("utf8").on("data", collect("stdout"));
    child.stderr.setEncoding("utf8").on("data", collect("stderr"));
    child.on("error", reject);
    child.on("close", (code) => resolve({ code: code ?? 1, ...output }));
    sendInput(child, input);
  });
}

export async function dockerOrThrow(args: string[], options?: DockerRun): Promise<string> {
  const { code, stdout, stderr } = await docker(args, options);
  if (code !== 0) throw new Error(`docker ${args[0]} failed: ${stderr.trim()}`);
  return stdout.trim();
}

export async function isRunning(container: string): Promise<boolean> {
  const { stdout } = await docker(["container", "inspect", "--format", "{{.State.Running}}", container]);
  return stdout.trim() === "true";
}

export async function imageProblem(image: string): Promise<string | undefined> {
  const { code, stderr } = await docker(["image", "inspect", image]).catch((error) => ({
    code: 1,
    stderr: String(error),
  }));
  if (code === 0) return undefined;
  if (/no such image/i.test(stderr)) return `The image ${image} is missing. Run: npm run build:image`;
  return `Docker is not available: ${stderr.trim()}`;
}
