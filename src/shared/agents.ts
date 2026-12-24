export const AGENT_TOOLS = ["shell", "files", "web_search", "web_fetch", "browser", "build_plugins"] as const;
export const AGENT_ICONS = [
  "robot",
  "compass",
  "code",
  "globe",
  "book",
  "pencil",
  "chart",
  "calendar",
  "mail",
  "search",
  "wrench",
  "beaker",
  "music",
  "camera",
  "heart",
  "bolt",
  "cube",
  "branch",
] as const;
export const AGENT_COLORS = ["slate", "teal", "blue", "violet", "pink", "red", "orange", "green"] as const;

export type AgentTool = (typeof AGENT_TOOLS)[number];
export type AgentIcon = (typeof AGENT_ICONS)[number];
export type AgentColor = (typeof AGENT_COLORS)[number];
export type Appearance = { icon: AgentIcon; color: AgentColor };

export const THINKING_LEVELS = ["off", "minimal", "low", "medium", "high"] as const;
export const PERMISSIONS = ["allow", "ask", "deny"] as const;

export type ThinkingLevel = (typeof THINKING_LEVELS)[number];
export type Permission = (typeof PERMISSIONS)[number];
export type Budget = { turns_per_run: number; cost_per_thread: number; cost_per_month: number };

export type AgentSettings = Appearance & {
  name: string;
  description: string;
  model: string;
  thinking: ThinkingLevel;
  tools: AgentTool[];
  network: boolean;
  computer: boolean;
  desktop: boolean;
  permissions: Record<string, Permission>;
  budget: Budget;
};
