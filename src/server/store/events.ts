import type { DatabaseSync } from "node:sqlite";
import type { ThreadEvent } from "../../shared/types.ts";

export function createEventStore(database: DatabaseSync) {
  return {
    record(threadId: string, at: number, type: string, data: Record<string, unknown> = {}) {
      database
        .prepare("INSERT INTO events (thread_id, at, type, data) VALUES (?, ?, ?, ?)")
        .run(threadId, at, type, JSON.stringify(data));
    },
    count(threadId: string, type: string): number {
      return database
        .prepare("SELECT COUNT(*) AS total FROM events WHERE thread_id = ? AND type = ?")
        .get(threadId, type)?.total as number;
    },
    ofThread: (threadId: string): ThreadEvent[] =>
      database
        .prepare("SELECT id, at, type, data FROM events WHERE thread_id = ? ORDER BY id")
        .all(threadId)
        .map((row) => ({
          id: row.id as number,
          at: row.at as number,
          type: row.type as string,
          data: JSON.parse(row.data as string),
        })),
  };
}
