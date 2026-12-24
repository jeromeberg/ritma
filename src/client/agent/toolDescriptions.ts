import type { AgentTool } from "../../shared/agents.ts";

export const TOOL_DESCRIPTIONS: Record<AgentTool, { label: string; hint: string }> = {
  shell: { label: "Shell", hint: "Run commands in its own container." },
  files: { label: "Files", hint: "Read and write files in its own container." },
  web_search: { label: "Web search", hint: "Search the web. Needs a Tavily key." },
  web_fetch: { label: "Read web pages", hint: "Open an address and read its text." },
  browser: { label: "Browser", hint: "Use a real browser that you can watch and take over." },
  build_plugins: { label: "Build plugins", hint: "Write new plugins and send them to your Inbox. Only you can install them. Needs Files or Shell." },
};

export const TOOL_NAMES = [
  "shell", "read_file", "write_file", "edit_file", "web_search", "web_fetch",
  "desktop_*", "desktop_screenshot", "desktop_act",
  "browser_*", "browser_open", "browser_read", "browser_scroll", "browser_screenshot", "browser_act",
  "start_thread", "list_threads", "change_thread", "finish_thread", "delegate", "list_agents",
  "read_own_file", "edit_own_prompt_or_memory", "propose_settings_change", "save_routine", "read_skill", "save_skill", "delete_skill", "read_documentation",
  "list_configuration", "read_configuration", "read_agent_memory", "change_configuration", "delete_agent_skill", "create_agent", "submit_plugin", "mcp__*",
];
