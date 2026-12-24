import assert from "node:assert/strict";
import type { App } from "../../src/server/app.ts";
import { answerApproval } from "../../src/server/permissions/answer.ts";
import { until } from "./app.ts";

export const pendingApproval = (app: App) => until("the approval waits", () => app.store.approvals.pending()[0]);

export async function approveNext(app: App, expected = /[^]*/) {
  const approval = await pendingApproval(app);
  assert.match(approval.detail, expected);
  await answerApproval(app, approval.id, true);
  return approval;
}
