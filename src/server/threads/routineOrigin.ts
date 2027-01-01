export const ROUTINE_ORIGIN = "routine:";

export const routineOrigin = (agentId: string, routineId: string, run: string | number) =>
  `${ROUTINE_ORIGIN}${agentId}:${routineId}:${run}`;

export const routineIdFrom = (origin: string): string | null =>
  origin.startsWith(ROUTINE_ORIGIN) ? (origin.split(":")[2] ?? null) : null;
