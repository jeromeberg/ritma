import type { DatabaseSync, SQLOutputValue } from "node:sqlite";
import type { Approval } from "../../shared/types.ts";

type StoredApproval = Omit<Approval, "source" | "canAlwaysAllow"> & { callTaskId: number; status: ApprovalStatus };
type ApprovalStatus = "pending" | "allowed" | "denied" | "withdrawn";
type NewApproval = Pick<Approval, "threadId" | "callId" | "tool" | "arguments" | "detail" | "createdAt"> & {
  callTaskId: number;
};

const SELECT = "SELECT approvals.*, threads.agent_id FROM approvals JOIN threads ON threads.id = approvals.thread_id";

function toApproval(row: Record<string, SQLOutputValue>): StoredApproval {
  return {
    id: row.id as number,
    threadId: row.thread_id as string,
    agentId: row.agent_id as string,
    callId: row.call_id as string,
    callTaskId: row.call_task_id as number,
    tool: row.tool as string,
    arguments: JSON.parse(row.arguments as string) as Record<string, unknown>,
    detail: row.detail as string,
    status: row.status as ApprovalStatus,
    createdAt: row.created_at as number,
  };
}

export function createApprovalStore(database: DatabaseSync) {
  return {
    insertOnce(approval: NewApproval): boolean {
      const { changes } = database
        .prepare(
          `INSERT OR IGNORE INTO approvals (thread_id, call_task_id, call_id, tool, arguments, detail, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`,
        )
        .run(
          approval.threadId,
          approval.callTaskId,
          approval.callId,
          approval.tool,
          JSON.stringify(approval.arguments),
          approval.detail,
          approval.createdAt,
        );
      return changes === 1;
    },
    get(id: number): StoredApproval | undefined {
      const row = database.prepare(`${SELECT} WHERE approvals.id = ?`).get(id);
      return row && toApproval(row);
    },
    byCallTask(callTaskId: number): StoredApproval | undefined {
      const row = database.prepare(`${SELECT} WHERE approvals.call_task_id = ?`).get(callTaskId);
      return row && toApproval(row);
    },
    pending: () =>
      database.prepare(`${SELECT} WHERE approvals.status = 'pending' ORDER BY approvals.id`).all().map(toApproval),
    settle(callTaskId: number, status: ApprovalStatus, at: number): boolean {
      const { changes } = database
        .prepare("UPDATE approvals SET status = ?, decided_at = ? WHERE call_task_id = ? AND status = 'pending'")
        .run(status, at, callTaskId);
      return changes === 1;
    },
    withdrawForThread(threadId: string, at: number) {
      database
        .prepare("UPDATE approvals SET status = 'withdrawn', decided_at = ? WHERE thread_id = ? AND status = 'pending'")
        .run(at, threadId);
    },
  };
}
