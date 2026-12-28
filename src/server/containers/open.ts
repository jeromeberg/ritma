import type { ChildProcessWithoutNullStreams } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import type { Readable } from "node:stream";
import { APP_NAME } from "../../shared/app.ts";
import { UserError } from "../errors.ts";
import { type Computers, openComputers } from "./computers.ts";
import { type McpServerContainers, openMcpServerContainers } from "./mcpServers.ts";
import {
  AGENT_IMAGE,
  BROWSER_IMAGE,
  docker,
  type DockerResult,
  dockerOrThrow,
  dockerStream,
  imageProblem,
  isRunning,
} from "./docker.ts";
import { type ContainerLimits, confinementFlags, instanceLabel } from "./flags.ts";

export type AgentSandbox = { agentId: string; network: boolean; computer: boolean; limits: ContainerLimits };
export type Command = {
  directory: string;
  argv: string[];
  input?: string | Uint8Array | Readable;
  timeoutSeconds: number;
  signal?: AbortSignal;
  onOutput?: (text: string) => void;
};

export type Containers = {
  readonly instance: string;
  readonly computers: Computers;
  readonly mcpServers: McpServerContainers;
  setComputers(agents: Map<string, ContainerLimits>): Promise<void>;
  start(sandbox: AgentSandbox): Promise<string>;
  run(sandbox: AgentSandbox, command: Command): Promise<DockerResult>;
  open(sandbox: AgentSandbox, command: Omit<Command, "input" | "onOutput">): Promise<ChildProcessWithoutNullStreams>;
  startBrowser(agentId: string, limits: ContainerLimits): Promise<string>;
  stopBrowser(agentId: string): Promise<void>;
  isAlive(name: string): Promise<boolean>;
  requireDocker(): Promise<void>;
  removeAgent(agentId: string): Promise<void>;
  close(): Promise<void>;
};

type Service = {
  name: string;
  image: string;
  network: string;
  limits: ContainerLimits;
  mount: string;
  options?: string[];
  command: string[];
};

const START_BROWSER = "rm -rf /profile/chromium/Singleton* /profile/.agent-browser/default.*; exec sleep infinity";
const RUN_IN_DIRECTORY =
  'echo $$ > "/tmp/run-$1"; mkdir -p "$2" && cd "$2" || exit 1; limit=$3; shift 3; exec timeout -k 5 "$limit" "$@"';
const ENTER_AS_USER = 'umask 022; mkdir -p "$1" && cd "$1" || exit 1; shift; exec "$@"';
const RUN_ON_COMPUTER = `echo $$ > "/tmp/run-$1"; directory=$2; limit=$3; shift 3; exec timeout -k 5 "$limit" setpriv --reuid 1000 --regid 1000 --init-groups sh -c '${ENTER_AS_USER}' enter "$directory" "$@"`;
const KILL_RUN = 'kill -TERM -- "-$(cat "/tmp/run-$1")"; sleep 2; kill -KILL -- "-$(cat "/tmp/run-$1")"';

async function removeLabelled(instance: string, list: string[], remove: string[]) {
  const ids = await dockerOrThrow([...list, "--quiet", "--filter", `label=${instanceLabel(instance)}`]);
  if (ids) await docker([...remove, ...ids.split("\n")]);
}

async function removeContainersAndNetworks(instance: string) {
  await removeLabelled(instance, ["ps", "--all"], ["rm", "--force", "--volumes"]);
  await removeLabelled(instance, ["network", "ls"], ["network", "rm"]);
}

export function openContainers(dataDirectory: string, reportError: (message: string) => void): Containers {
  const instance = createHash("sha256").update(dataDirectory).digest("hex").slice(0, 10);
  const running = new Map<string, { key: string; name: Promise<string> }>();
  const cleaned = removeContainersAndNetworks(instance).catch(() => undefined);

  const nameOf = (agentId: string) => `${APP_NAME}-${instance}-${agentId}`;
  const browserOf = (agentId: string) => `${nameOf(agentId)}_browser`;
  const computers = openComputers(instance, nameOf, reportError);
  const mcpServers = openMcpServerContainers({ instance, nameOf, cleaned, reportError });

  const ensureNetwork = async (name: string) => {
    await cleaned;
    const network = nameOf(name);
    const { code } = await docker(["network", "inspect", network]);
    if (code !== 0) await dockerOrThrow(["network", "create", "--label", instanceLabel(instance), network]);
    return network;
  };

  const startService = async ({ name, image, network, limits, mount, options = [], command }: Service) => {
    await cleaned;
    await docker(["rm", "--force", name]);
    await dockerOrThrow([
      "run",
      "--detach",
      "--name",
      name,
      ...confinementFlags(instance, limits, network),
      "--volume",
      `${name}:${mount}`,
      ...options,
      image,
      ...command,
    ]);
    return name;
  };

  const removeLocked = async (agentId: string) => {
    if (running.delete(agentId)) await docker(["rm", "--force", nameOf(agentId)]);
  };

  const startContainer = async ({ agentId, network, limits }: AgentSandbox) =>
    startService({
      name: nameOf(agentId),
      image: AGENT_IMAGE,
      limits,
      mount: "/workspace",
      network: network ? await ensureNetwork(agentId) : "none",
      options: ["--env", "HOME=/workspace/.home"],
      command: ["sleep", "infinity"],
    });

  const startBrowser = async (agentId: string, limits: ContainerLimits) => {
    const problem = await imageProblem(BROWSER_IMAGE);
    if (problem) throw new Error(problem);
    return startService({
      name: browserOf(agentId),
      image: BROWSER_IMAGE,
      limits,
      mount: "/profile",
      network: await ensureNetwork(`${agentId}_browser`),
      options: ["--shm-size", "512m"],
      command: ["sh", "-c", START_BROWSER],
    });
  };

  const containerFor = async (sandbox: AgentSandbox): Promise<string> => {
    if (sandbox.computer) return computers.start(sandbox.agentId);
    const key = JSON.stringify(sandbox);
    const current = running.get(sandbox.agentId);
    if (current?.key === key) {
      const name = await current.name;
      if (await isRunning(name)) return name;
      if (running.get(sandbox.agentId) !== current) return containerFor(sandbox);
    }
    const name = startContainer(sandbox);
    running.set(sandbox.agentId, { key, name });
    name.catch(() => running.delete(sandbox.agentId));
    return name;
  };

  const prepare = async (sandbox: AgentSandbox, { directory, argv, timeoutSeconds, signal }: Command) => {
    signal?.throwIfAborted();
    const container = await containerFor(sandbox);
    signal?.throwIfAborted();
    const runId = randomUUID();
    const user = sandbox.computer ? ["--user", "0:0"] : [];
    const kill = () => void docker(["exec", ...user, container, "bash", "-c", KILL_RUN, "kill", runId]);
    signal?.addEventListener("abort", kill, { once: true });
    const wrapped = [
      "sh",
      "-c",
      sandbox.computer ? RUN_ON_COMPUTER : RUN_IN_DIRECTORY,
      "run",
      runId,
      directory,
      String(timeoutSeconds),
      ...argv,
    ];
    return {
      args: ["exec", "--interactive", ...user, container, ...wrapped],
      finished: () => signal?.removeEventListener("abort", kill),
    };
  };

  return {
    instance,
    computers,
    mcpServers,
    async setComputers(agents) {
      await Promise.all([computers.setWanted(agents), ...[...agents.keys()].map(removeLocked)]);
    },
    startBrowser,
    async stopBrowser(agentId) {
      await dockerOrThrow(["rm", "--force", browserOf(agentId)]);
    },
    isAlive: isRunning,
    start: containerFor,
    async run(sandbox, command) {
      const { args, finished } = await prepare(sandbox, command);
      return docker(args, {
        input: command.input,
        onOutput: command.onOutput,
        timeoutSeconds: command.timeoutSeconds,
      }).finally(finished);
    },
    async open(sandbox, command) {
      const { args, finished } = await prepare(sandbox, command);
      const child = dockerStream(args, { timeoutSeconds: command.timeoutSeconds });
      child.once("close", finished).once("error", finished);
      return child;
    },
    async requireDocker() {
      await dockerOrThrow(["version"]).catch(() => {
        throw new UserError("Docker does not answer, and the agent's files are there. Start it, then try again.");
      });
    },
    async removeAgent(agentId) {
      await cleaned;
      await running.get(agentId)?.name.catch(() => undefined);
      running.delete(agentId);
      await computers.remove(agentId);
      const names = [nameOf(agentId), browserOf(agentId)];
      await docker(["rm", "--force", ...names]);
      await docker(["network", "rm", ...names]);
      await dockerOrThrow(["volume", "rm", "--force", ...names]);
    },
    async close() {
      mcpServers.close();
      await Promise.all([computers.close(), removeContainersAndNetworks(instance)]).catch(() => undefined);
    },
  };
}
