import type { AgentSettings } from "../../shared/agents.ts";

type Rules = AgentSettings["permissions"];

const EVERYTHING = "*";
const KEEPS_ASKING = /delete|remove|send/i;

export const allowsEverything = (rules: Rules): boolean => rules[EVERYTHING] === "allow";

export function allowEverything(rules: Rules, serverTools: string[]): Rules {
  const asking = serverTools.filter((tool) => KEEPS_ASKING.test(tool.split("__").slice(2).join("__")));
  return { ...Object.fromEntries(asking.map((tool) => [tool, "ask"])), ...rules, [EVERYTHING]: "allow" };
}

export function stopAllowingEverything({ [EVERYTHING]: _removed, ...rules }: Rules): Rules {
  return rules;
}
