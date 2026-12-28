export const AGENT_TOOLS = ["shell", "files", "web_search", "web_fetch", "browser", "build_plugins"] as const;
export const AGENT_AVATARS = [
  "bob",
  "twintails",
  "long",
  "ponytail",
  "buns",
  "braids",
  "curls",
  "waves",
  "pixie",
  "topbun",
  "puffs",
  "hijab",
  "beret",
  "cat",
  "sidebraid",
  "ringlets",
  "tousled",
  "spiky",
  "sidepart",
  "curlytop",
  "quiff",
  "bowl",
  "curtains",
  "locs",
  "buzz",
  "beanie",
  "cap",
  "mohawk",
  "topknot",
  "shaggy",
  "afro",
  "beard",
] as const;
export const AGENT_COLORS = ["slate", "teal", "blue", "violet", "pink", "red", "orange", "green"] as const;

export type AgentTool = (typeof AGENT_TOOLS)[number];
export type AgentAvatar = (typeof AGENT_AVATARS)[number];
export type AgentColor = (typeof AGENT_COLORS)[number];
export type Appearance = { avatar: AgentAvatar; color: AgentColor };

export const THINKING_LEVELS = ["off", "minimal", "low", "medium", "high"] as const;
export const PERMISSIONS = ["allow", "ask", "deny"] as const;

export type ThinkingLevel = (typeof THINKING_LEVELS)[number];
export type ThinkingChoice = { level: ThinkingLevel; levels: ThinkingLevel[] };
export type Permission = (typeof PERMISSIONS)[number];
export type Budget = { turns_per_run: number; cost_per_thread: number; cost_per_month: number };

export type AgentSettings = Appearance & {
  name: string;
  description: string;
  model: string | null;
  thinking: ThinkingLevel;
  tools: AgentTool[];
  network: boolean;
  computer: boolean;
  desktop: boolean;
  permissions: Record<string, Permission>;
  budget: Budget;
};
