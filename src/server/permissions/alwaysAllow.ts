import type { Approval } from "../../shared/types.ts";
import type { App } from "../app.ts";
import { editYaml, setValue } from "../config/editYaml.ts";
import { UserError } from "../errors.ts";
import { requireThread, toolsetOf } from "../threads/lookup.ts";
import { answerApproval, pendingApproval } from "./answer.ts";

const FILE = "agent.yaml";

export function canAlwaysAllow(app: App, { threadId, tool }: Pick<Approval, "threadId" | "tool">): boolean {
  const definition = app.runtime.toolIn(toolsetOf(requireThread(app, threadId)), tool);
  return definition !== undefined && !definition.alwaysAsks;
}

export async function alwaysAllow(app: App, id: number) {
  const approval = pendingApproval(app, id);
  if (!canAlwaysAllow(app, approval)) throw new UserError("This tool asks every time, so it needs your answer here");
  const addRule = editYaml(FILE, (document) => setValue(document, ["permissions", approval.tool], "allow"));
  await app.config.editFile(approval.agentId, FILE, addRule, "user");
  await answerApproval(app, id, true);
}
