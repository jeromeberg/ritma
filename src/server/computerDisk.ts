import type { ComputerInfo } from "../shared/computer.ts";
import type { App } from "./app.ts";

export async function measureComputer(app: App, agentId: string): Promise<ComputerInfo> {
  const info = await app.containers.computers.info(agentId);
  if (info.usesMuchDisk) app.fullComputers.add(agentId);
  else app.fullComputers.delete(agentId);
  app.changed();
  return info;
}

export async function measureComputers(app: App) {
  for (const { id, computer } of app.config.agents.values()) if (computer) await measureComputer(app, id);
}
