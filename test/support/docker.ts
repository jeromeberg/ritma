import { execFileSync } from "node:child_process";

export const docker = (...args: string[]) =>
  execFileSync("docker", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

export const quietly = (work: () => unknown) => {
  try {
    work();
  } catch {}
};

export function removeComputer(instance: string, agentId: string) {
  const name = `ritma-${instance}-${agentId}`;
  quietly(() => docker("rm", "--force", `${name}_computer`, `${name}_guard`));
  quietly(() =>
    docker("rm", "--force", ...docker("ps", "--all", "--quiet", "--filter", `network=${name}_guard`).split("\n")),
  );
  quietly(() => docker("network", "rm", `${name}_guard`));
  quietly(() => docker("volume", "rm", "--force", name));
  quietly(() =>
    docker(
      "rmi",
      ...docker(
        "image",
        "ls",
        "--filter",
        `reference=ritma-snapshot:${instance}-${agentId}.*`,
        "--format",
        "{{.Repository}}:{{.Tag}}",
      ).split("\n"),
    ),
  );
  quietly(() => docker("image", "prune", "--force", "--filter", `label=app.computer.owner=${instance}-${agentId}`));
}
