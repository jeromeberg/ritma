import type { AgentSandbox, Command, Containers } from "../containers/open.ts";
import type { DockerResult } from "../containers/docker.ts";

export type Workspace = {
  readonly network: boolean;
  readonly computer: boolean;
  run(conversationId: number, command: Omit<Command, "directory">): Promise<DockerResult>;
};

export function createWorkspace(
  containers: Containers,
  sandbox: AgentSandbox,
  directoryOf: (conversationId: number) => string,
  onFinished: () => void,
): Workspace {
  return {
    network: sandbox.network,
    computer: sandbox.computer,
    run: (conversationId, command) =>
      containers.run(sandbox, { ...command, directory: directoryOf(conversationId) }).finally(onFinished),
  };
}
