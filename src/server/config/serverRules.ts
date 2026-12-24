const EVERY_SERVER = "mcp__";
const prefixOf = (id: string) => `mcp__${id}__`;

export const isRuleOf = (id: string, rule: string): boolean => rule.startsWith(prefixOf(id));

export function reachesServer(id: string, rule: string): boolean {
  const start = rule.slice(0, -1);
  return (
    isRuleOf(id, rule) || (rule.endsWith("*") && start.length > EVERY_SERVER.length && prefixOf(id).startsWith(start))
  );
}
