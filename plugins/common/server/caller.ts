type Call = { _meta?: Record<string, unknown> };

export function callerOf({ _meta }: Call): string {
  const agent = _meta?.["ritma/agent"];
  if (typeof agent !== "string") throw new Error("Only agents can use this tool.");
  return agent;
}
