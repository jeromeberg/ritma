import { isDeepStrictEqual } from "node:util";
import { type LocalServer, YOU } from "../../shared/mcpServers.ts";
import { createLocks } from "../locks.ts";
import type { ServerSource } from "../mcp/sources.ts";
import { AGENT_IMAGE, docker, dockerOrThrow, isRunning } from "./docker.ts";
import { type ContainerLimits, confinementFlags, instanceLabel } from "./flags.ts";
import { forwardingOptions, forwardingRules, waitForForwarder } from "./forwarder.ts";
import { applyRules, hostNetworks, internetRules, startGuard } from "./guard.ts";
import { openPluginImages, type PluginImages } from "./pluginImages.ts";

type ServerRun = {
  source: ServerSource;
  server: LocalServer;
  owner: string;
  isTrial: boolean;
  limits: ContainerLimits;
  environment: Record<string, string>;
};
type CreatedServer = { id: string; stop(): Promise<void> };
type Hosts = LocalServer["hosts"];

export type McpServerContainers = {
  create(run: ServerRun): Promise<CreatedServer>;
  hasData(pluginId: string): Promise<boolean>;
  checkNetworks(): Promise<void>;
  removeData(pluginId: string): Promise<void>;
  removeUnusedImages: PluginImages["removeUnused"];
  close(): void;
};

type Setting = {
  instance: string;
  nameOf(name: string): string;
  cleaned: Promise<unknown>;
  reportError(message: string): void;
};

const STOP_SECONDS = "3";
const NETWORK_CHECK_MS = 60_000;
const CODE_DIRECTORY = "/plugin";
const TRIAL_DATA = "/data:size=256m";

const rulesFor = (hosts: Hosts, networks: string[]) =>
  hosts === "any" ? internetRules(networks) : forwardingRules(networks);

export function openMcpServerContainers({ instance, nameOf, cleaned, reportError }: Setting): McpServerContainers {
  const lock = createLocks();
  const images = openPluginImages(instance);
  const current = new Map<string, string>();
  const guarded = new Map<string, { hosts: Hosts; networks: string[] }>();

  const containerOf = ({ kind, id }: Pick<ServerSource, "kind" | "id">, owner: string, isTrial: boolean) =>
    nameOf(`${kind}_${id}_${isTrial ? "trial" : owner === YOU ? "you" : `agent_${owner}`}`);
  const volumeOf = (pluginId: string) => nameOf(`plugin_${pluginId}_data`);
  const guardOf = (container: string) => `${container}_guard`;

  const remove = async (container: string) => {
    current.delete(container);
    await docker(["stop", "--time", STOP_SECONDS, container]);
    await docker(["rm", "--force", "--volumes", container]);
    if (!guarded.delete(container)) return;
    await docker(["rm", "--force", guardOf(container)]);
    await docker(["network", "rm", guardOf(container)]);
  };

  const stop = async (container: string, id: string, { source, isTrial }: ServerRun) => {
    if (current.get(container) !== id) return;
    await remove(container);
    if (isTrial) images.forgetTrial(source.id);
  };

  const openNetwork = async (container: string, hostname: string, hosts: Hosts): Promise<string> => {
    if (hosts.length === 0) return "none";
    const networks = hostNetworks();
    guarded.set(container, { hosts, networks });
    const name = guardOf(container);
    const guard = {
      name,
      label: instanceLabel(instance),
      hostname,
      ...(hosts === "any" ? {} : forwardingOptions(hosts)),
    };
    await startGuard(guard, false, rulesFor(hosts, networks));
    if (hosts !== "any") await waitForForwarder(name);
    return `container:${name}`;
  };

  const prepareVolume = async (pluginId: string) => {
    const volume = volumeOf(pluginId);
    await dockerOrThrow([
      "run",
      "--rm",
      "--label",
      instanceLabel(instance),
      "--network",
      "none",
      "--user",
      "0:0",
      "--cap-drop",
      "ALL",
      "--cap-add",
      "CHOWN",
      "--read-only",
      "--volume",
      `${volume}:/data:nocopy`,
      AGENT_IMAGE,
      "chown",
      "1000:1000",
      "/data",
    ]);
    return volume;
  };

  const dataFlags = async ({ source: { plugin }, isTrial }: ServerRun) => {
    if (!plugin?.manifest.data) return [];
    return isTrial ? ["--tmpfs", TRIAL_DATA] : ["--volume", `${await prepareVolume(plugin.id)}:/data:nocopy`];
  };

  const createContainer = async (name: string, run: ServerRun) => {
    const { source, server, isTrial, limits, environment } = run;
    const image = await images.prepare(source.plugin, server.image, isTrial);
    const data = await dataFlags(run);
    const network = await openNetwork(name, source.id, server.hosts);
    return dockerOrThrow(
      [
        "create",
        "--interactive",
        "--pull",
        "never",
        "--log-driver",
        "none",
        "--name",
        name,
        ...confinementFlags(instance, limits, network),
        ...data,
        "--env",
        "HOME=/tmp",
        ...Object.keys(environment).flatMap((variable) => ["--env", variable]),
        "--workdir",
        source.plugin?.codeHash ? CODE_DIRECTORY : "/tmp",
        image,
        server.command,
        ...server.args,
      ],
      { environment },
    );
  };

  const renew = async (container: string) => {
    const guard = guarded.get(container);
    if (!guard) return;
    if (!(await isRunning(guardOf(container)))) return remove(container);
    const networks = hostNetworks();
    if (isDeepStrictEqual(guard.networks, networks)) return;
    try {
      await applyRules(guardOf(container), rulesFor(guard.hosts, networks));
      guarded.set(container, { ...guard, networks });
    } catch (error) {
      await remove(container);
      reportError(`The network block of the container ${container} could not be renewed: ${error}`);
    }
  };
  const checkNetworks = async () =>
    void (await Promise.all([...guarded.keys()].map((container) => lock(container, () => renew(container)))));
  const keepBlocksCurrent = setInterval(
    () =>
      void checkNetworks().catch((error) =>
        reportError(`The network of the plugins and connectors could not be checked: ${error}`),
      ),
    NETWORK_CHECK_MS,
  ).unref();

  return {
    create(run) {
      const name = containerOf(run.source, run.owner, run.isTrial);
      return lock(name, async () => {
        await cleaned;
        await remove(name);
        try {
          const id = await createContainer(name, run);
          current.set(name, id);
          return { id, stop: () => lock(name, () => stop(name, id, run)) };
        } catch (error) {
          await remove(name);
          throw error;
        }
      });
    },
    async hasData(pluginId) {
      const { code, stderr } = await docker(["volume", "inspect", volumeOf(pluginId)]);
      return code === 0 || !/no such volume/i.test(stderr);
    },
    checkNetworks,
    async removeData(pluginId) {
      const container = containerOf({ kind: "plugin", id: pluginId }, YOU, false);
      await lock(container, async () => {
        await remove(container);
        await dockerOrThrow(["volume", "rm", "--force", volumeOf(pluginId)]);
      });
    },
    removeUnusedImages: images.removeUnused,
    close: () => clearInterval(keepBlocksCurrent),
  };
}
