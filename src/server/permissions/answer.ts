import type { App } from "../app.ts";
import { UserError } from "../errors.ts";

export async function answerApproval(app: App, id: number, allow: boolean) {
  const approval = app.store.approvals.get(id);
  if (approval?.status !== "pending") throw new UserError("This approval was already answered or withdrawn");
  const result = await app.runtime.answerApproval(approval.callTaskId, allow);
  if (result === "closed") app.store.approvals.settle(approval.callTaskId, "withdrawn", app.now());
  app.changed();
}
