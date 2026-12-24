import type { AgentConfig } from "../config/schema.ts";
import type { ToolDefinition } from "../runtime/types.ts";

type Decision = "allow" | "ask" | "deny";

function matches(pattern: string, tool: string): boolean {
  return pattern.endsWith("*") ? tool.startsWith(pattern.slice(0, -1)) : pattern === tool;
}

function mostSpecificRule(rules: Record<string, Decision>, tool: string): Decision | undefined {
  const matching = Object.keys(rules).filter((pattern) => matches(pattern, tool));
  const exact = matching.find((pattern) => pattern === tool);
  const longest = matching.sort((a, b) => b.length - a.length)[0];
  const chosen = exact ?? longest;
  return chosen === undefined ? undefined : rules[chosen];
}

export function decide(
  agent: Pick<AgentConfig, "permissions">,
  tool: Pick<ToolDefinition, "name" | "effect" | "alwaysAsks">,
): Decision {
  const decision = mostSpecificRule(agent.permissions, tool.name) ?? (tool.effect === "outside" ? "ask" : "allow");
  return tool.alwaysAsks && decision === "allow" ? "ask" : decision;
}
