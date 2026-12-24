import type { DatabaseSync } from "node:sqlite";

export function createRoutineCheckStore(database: DatabaseSync) {
  return {
    lastCheck(agentId: string, routineId: string): number | undefined {
      return database
        .prepare("SELECT checked_at FROM routine_checks WHERE agent_id = ? AND routine_id = ?")
        .get(agentId, routineId)?.checked_at as number | undefined;
    },
    known: () =>
      database
        .prepare("SELECT agent_id, routine_id FROM routine_checks")
        .all()
        .map((row) => ({ agentId: row.agent_id as string, routineId: row.routine_id as string })),
    forget(agentId: string, routineId: string) {
      database.prepare("DELETE FROM routine_checks WHERE agent_id = ? AND routine_id = ?").run(agentId, routineId);
    },
    setLastCheck(agentId: string, routineId: string, at: number) {
      database
        .prepare("INSERT OR REPLACE INTO routine_checks (agent_id, routine_id, checked_at) VALUES (?, ?, ?)")
        .run(agentId, routineId, at);
    },
  };
}
