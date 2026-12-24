import { isDeepStrictEqual } from "node:util";
import { type ComputerInfo, MUCH_DISK_GIGABYTES } from "../../shared/computer.ts";
import { UserError } from "../errors.ts";
import { createLocks } from "../locks.ts";
import { listSnapshots, snapshotName, systemBytes, workspaceBytes } from "./computerDisk.ts";
import { COMPUTER_IMAGE, docker, dockerOrThrow, imageProblem } from "./docker.ts";
import type { ContainerLimits } from "./flags.ts";
import { hostNetworks, internetRules, startGuard } from "./guard.ts";

type Inspected = { id: string; running: boolean; network: string };

export type Computers = {
  setWanted(agents: Map<string, ContainerLimits>): Promise<void>;
  start(agentId: string): Promise<string>;
  restart(agentId: string): Promise<void>;
  snapshot(agentId: string): Promise<void>;
  restore(agentId: string, snapshot: string): Promise<void>;
  removeSnapshot(agentId: string, snapshot: string): Promise<void>;
  reset(agentId: string): Promise<void>;
  remove(agentId: string): Promise<void>;
  info(agentId: string): Promise<ComputerInfo>;
  onStop(listener: (agentId: string) => void): void;
  close(): Promise<void>;
};

type Prepared = { limits: ContainerLimits; networks: string[] };

const CAPABILITIES = ["AUDIT_WRITE", "CHOWN", "DAC_OVERRIDE", "FOWNER", "FSETID", "KILL", "SETGID", "SETUID"];
const STOP_SECONDS = "3";
const NETWORK_CHECK_MS = 60_000;

const limitFlags = ({ memory, cpus, processes }: ContainerLimits) => [
  "--memory",
  memory,
  "--memory-swap",
  memory,
  "--cpus",
  String(cpus),
  "--pids-limit",
  String(processes),
];

async function inspect(name: string): Promise<Inspected | undefined> {
  const { code, stdout } = await docker([
    "container",
    "inspect",
    "--format",
    "{{.Id}} {{.State.Running}} {{.HostConfig.NetworkMode}}",
    name,
  ]);
  if (code !== 0) return undefined;
  const [id = "", running, network = ""] = stdout.trim().split(" ");
  return { id, running: running === "true", network };
}

export function openComputers(
  instance: string,
  nameOf: (agentId: string) => string,
  reportError: (message: string) => void,
): Computers {
  const label = `app.computer=${instance}`;
  const lock = createLocks();
  const imageLock = createLocks();
  const prepared = new Map<string, Prepared>();
  let wanted = new Map<string, ContainerLimits>();
  let closed = false;
  const stopListeners: ((agentId: string) => void)[] = [];

  const computerOf = (agentId: string) => `${nameOf(agentId)}_computer`;
  const nextOf = (agentId: string) => `${computerOf(agentId)}_next`;
  const ownerLabel = (agentId: string) => `app.computer.owner=${ownerOf(agentId)}`;
  const guardOf = (agentId: string) => ({ name: `${nameOf(agentId)}_guard`, label, hostname: agentId });
  const ownerOf = (agentId: string) => `${instance}-${agentId}`;

  const stopLeftovers = async () => {
    const running = await dockerOrThrow(["ps", "--quiet", "--filter", `label=${label}`]);
    if (running) await docker(["stop", "--time", STOP_SECONDS, ...running.split("\n")]);
  };
  const keepBlockCurrent = setInterval(() => {
    const outdated = [...prepared].filter(([, { networks }]) => !isDeepStrictEqual(networks, hostNetworks()));
    for (const [agentId] of outdated)
      inTurn(agentId, () => ensure(agentId)).catch((error) =>
        reportError(`The network block of ${agentId} could not be renewed: ${error}`),
      );
  }, NETWORK_CHECK_MS).unref();
  const cleaned = stopLeftovers().catch(() => undefined);

  const limitsOf = (agentId: string): ContainerLimits => {
    const limits = wanted.get(agentId);
    if (!limits) throw new UserError("This agent's computer is switched off");
    return limits;
  };

  const inTurn = <T>(agentId: string, work: () => Promise<T>) =>
    lock(agentId, async () => {
      await cleaned;
      return work();
    });

  const forget = (agentId: string) => {
    prepared.delete(agentId);
    stopListeners.forEach((listener) => listener(agentId));
  };

  const stop = async (agentId: string) => {
    forget(agentId);
    await docker(["stop", "--time", STOP_SECONDS, computerOf(agentId), guardOf(agentId).name]);
  };

  const create = (agentId: string, name: string, image: string) =>
    dockerOrThrow([
      "create",
      "--name",
      name,
      "--label",
      label,
      "--label",
      ownerLabel(agentId),
      "--init",
      "--user",
      "1000:1000",
      "--cap-drop",
      "ALL",
      ...CAPABILITIES.flatMap((capability) => ["--cap-add", capability]),
      "--security-opt",
      "no-new-privileges=false",
      ...limitFlags(limitsOf(agentId)),
      "--shm-size",
      "512m",
      "--tmpfs",
      "/tmp:exec,size=1g",
      "--network",
      `container:${guardOf(agentId).name}`,
      "--volume",
      `${nameOf(agentId)}:/workspace`,
      "--env",
      "HOME=/workspace/.home",
      "--env",
      "LANG=C.UTF-8",
      "--env",
      "DISPLAY=:1",
      image,
      "sleep",
      "infinity",
    ]);

  const changeImages = (args: string[]) => imageLock("images", () => docker(args));
  const commit = (agentId: string, name: string[] = []) =>
    imageLock("images", () => dockerOrThrow(["commit", computerOf(agentId), ...name]));
  const removeUnusedCopies = (agentId: string) =>
    changeImages(["image", "prune", "--force", "--filter", `label=${ownerLabel(agentId)}`]);

  const findComputer = async (agentId: string): Promise<Inspected | undefined> => {
    const name = computerOf(agentId);
    const found = await inspect(name);
    const hasInterruptedReplacement = !found && (await docker(["rename", nextOf(agentId), name])).code === 0;
    return hasInterruptedReplacement ? inspect(name) : found;
  };

  const replace = async (agentId: string, image: string) => {
    const next = nextOf(agentId);
    await docker(["rm", "--force", next]);
    await create(agentId, next, image);
    await docker(["rm", "--force", computerOf(agentId)]);
    await dockerOrThrow(["rename", next, computerOf(agentId)]);
    await removeUnusedCopies(agentId);
  };

  const keepOnNewGuard = async (agentId: string) => replace(agentId, await commit(agentId));

  const guardNetwork = async (agentId: string, exists: boolean, networks: string[]) => {
    try {
      await startGuard(guardOf(agentId), exists, internetRules(networks));
    } catch (error) {
      await stop(agentId);
      throw error;
    }
  };

  const ensure = async (agentId: string, image?: string): Promise<string> => {
    const name = computerOf(agentId);
    const limits = limitsOf(agentId);
    const networks = hostNetworks();
    const isPrepared = isDeepStrictEqual(prepared.get(agentId), { limits, networks });
    const [computer, guard] = await Promise.all([findComputer(agentId), inspect(guardOf(agentId).name)]);
    const isJoined = computer?.network === `container:${guard?.id}`;
    if (!image && computer?.running && guard?.running && isJoined && isPrepared) return name;

    if (image || !computer?.running || !guard?.running || !isJoined) forget(agentId);
    const problem = await imageProblem(COMPUTER_IMAGE);
    if (problem) throw new UserError(problem);
    if (computer?.running && !(guard?.running && isJoined)) await docker(["stop", "--time", STOP_SECONDS, name]);
    await guardNetwork(agentId, guard !== undefined, networks);
    if (image || !computer) await replace(agentId, image ?? COMPUTER_IMAGE);
    else if (computer.network !== `container:${(await inspect(guardOf(agentId).name))?.id}`)
      await keepOnNewGuard(agentId);
    await dockerOrThrow(["update", ...limitFlags(limits), name]);
    await dockerOrThrow(["start", name]);
    prepared.set(agentId, { limits, networks });
    return name;
  };

  const requireSnapshot = async (agentId: string, id: string) => {
    if (!(await listSnapshots(ownerOf(agentId))).some((snapshot) => snapshot.id === id))
      throw new UserError("This snapshot does not exist");
    return snapshotName(ownerOf(agentId), id);
  };

  const deleteImage = async (image: string) => {
    const { code, stderr } = await changeImages(["image", "rm", image]);
    if (code === 0) return;
    throw new UserError(
      /being used|in use|is using/i.test(stderr)
        ? "The computer runs from this snapshot. Reset it or restore another one first."
        : "The snapshot could not be deleted",
    );
  };

  return {
    async setWanted(agents) {
      if (closed) return;
      const before = wanted;
      wanted = agents;
      const switchedOff = [...before.keys()].filter((agentId) => !agents.has(agentId));
      const changed = [...agents.keys()].filter((agentId) => prepared.has(agentId));
      await Promise.all([
        ...switchedOff.map((agentId) => inTurn(agentId, () => stop(agentId))),
        ...changed.map((agentId) => inTurn(agentId, () => ensure(agentId))),
      ]);
    },
    start: (agentId) => inTurn(agentId, () => ensure(agentId)),
    restart: (agentId) =>
      inTurn(agentId, async () => {
        limitsOf(agentId);
        await stop(agentId);
        await ensure(agentId);
      }),
    snapshot: (agentId) =>
      inTurn(agentId, async () => {
        if (!(await inspect(computerOf(agentId)))) throw new UserError("There is no computer yet");
        await commit(agentId, [snapshotName(ownerOf(agentId), String(Date.now()))]);
      }),
    restore: (agentId, snapshot) =>
      inTurn(agentId, async () => void (await ensure(agentId, await requireSnapshot(agentId, snapshot)))),
    removeSnapshot: (agentId, snapshot) =>
      inTurn(agentId, async () => deleteImage(await requireSnapshot(agentId, snapshot))),
    reset: (agentId) => inTurn(agentId, async () => void (await ensure(agentId, COMPUTER_IMAGE))),
    remove: (agentId) =>
      inTurn(agentId, async () => {
        forget(agentId);
        await docker(["rm", "--force", computerOf(agentId), nextOf(agentId), guardOf(agentId).name]);
        await docker(["network", "rm", guardOf(agentId).name]);
        for (const { id } of await listSnapshots(ownerOf(agentId)))
          await deleteImage(snapshotName(ownerOf(agentId), id));
        await removeUnusedCopies(agentId);
      }),
    async info(agentId) {
      await cleaned;
      const name = computerOf(agentId);
      const [computer, snapshots] = await Promise.all([inspect(name), listSnapshots(ownerOf(agentId))]);
      if (!computer) return { status: "none", systemBytes: 0, workspaceBytes: null, snapshots, usesMuchDisk: false };
      const [system, workspace] = await Promise.all([
        systemBytes(name),
        computer.running ? workspaceBytes(name) : null,
      ]);
      const total = system + (workspace ?? 0) + snapshots.reduce((bytes, snapshot) => bytes + snapshot.bytes, 0);
      return {
        status: computer.running ? "running" : "stopped",
        systemBytes: system,
        workspaceBytes: workspace,
        snapshots,
        usesMuchDisk: total > MUCH_DISK_GIGABYTES * 1024 ** 3,
      };
    },
    onStop: (listener) => void stopListeners.push(listener),
    async close() {
      closed = true;
      clearInterval(keepBlockCurrent);
      await cleaned;
      const switchedOn = [...wanted.keys()];
      wanted = new Map();
      await Promise.all(switchedOn.map((agentId) => inTurn(agentId, () => stop(agentId))));
    },
  };
}
