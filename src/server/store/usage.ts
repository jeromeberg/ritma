import type { DatabaseSync } from "node:sqlite";
import type { Cost, Inspection } from "../../shared/types.ts";

type TokenCounts = { input: number; output: number; cacheRead: number; cacheWrite: number };
type UsageRecord = TokenCounts & {
  threadId: string;
  agentId: string;
  at: number;
  month: string;
  model: string;
  dollars: number | null;
  estimate: number;
};

const COST = `SELECT COALESCE(SUM(dollars), 0) AS dollars, COALESCE(MAX(dollars IS NULL), 0) AS has_unknown,
  COALESCE(SUM(input + output + cache_read + cache_write), 0) AS tokens FROM usage`;

export function createUsageStore(database: DatabaseSync) {
  const cost = (where: string, ...values: string[]): Cost => {
    const row = database.prepare(`${COST} WHERE ${where}`).get(...values)!;
    return { dollars: row.dollars as number, hasUnknown: row.has_unknown === 1, tokens: row.tokens as number };
  };
  return {
    insert(record: UsageRecord) {
      database
        .prepare(
          `INSERT INTO usage (thread_id, agent_id, at, month, model, input, output, cache_read, cache_write, dollars, estimate)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          record.threadId,
          record.agentId,
          record.at,
          record.month,
          record.model,
          record.input,
          record.output,
          record.cacheRead,
          record.cacheWrite,
          record.dollars,
          record.estimate,
        );
    },
    ofThread: (threadId: string) => cost("thread_id = ?", threadId),
    ofMonth: (agentId: string, month: string) => cost("agent_id = ? AND month = ?", agentId, month),
    byModel: (threadId: string) =>
      database
        .prepare(
          `SELECT model, SUM(input) AS input, SUM(output) AS output, SUM(cache_read) AS cacheRead, SUM(cache_write) AS cacheWrite,
             CASE WHEN MAX(dollars IS NULL) = 1 THEN NULL ELSE SUM(dollars) END AS dollars, SUM(estimate) AS estimate
           FROM usage WHERE thread_id = ? GROUP BY model ORDER BY model`,
        )
        .all(threadId) as unknown as (Inspection["usage"][number] & { estimate: number })[],
  };
}
