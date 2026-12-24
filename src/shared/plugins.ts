import type { AgentIcon } from "./agents.ts";
import type { LocalServer } from "./mcpServers.ts";
import type { McpTool, ServerStatus } from "./types.ts";

export const PLUGIN_FILE = "plugin.yaml";
export const PLUGIN_VIEW = "view.html";
export const PLUGIN_SKILL = "skill.md";
export const PLUGIN_README = "README.md";
export const PLUGIN_IMAGES = "images/";
export const VIEW_PROTOCOL_VERSION = "2026-01-26";

export const MAX_PAGE_TEXT = 2_000;

export type PluginManifest = {
  name: string;
  description: string;
  icon: AgentIcon;
  version?: string;
  author?: string;
  website?: string;
  server?: LocalServer;
  data: boolean;
  page: boolean;
  opens: string[];
  confirm: string[];
  events: string[];
};

export type OpenPage = { plugin: string; text: string };

export type PluginAgent = { id: string; name: string; model: string };

export type PluginSummary = PluginManifest & {
  id: string;
  enabled: boolean;
  hasSkill: boolean;
  viewVersion: string;
  connection: Omit<ServerStatus, "name"> | null;
  changes: number;
  agents: PluginAgent[];
};

export type PluginDetails = { files: string[]; tools: McpTool[]; readme: string | null };
export type BundledPlugin = PluginManifest & { id: string; isInstalled: boolean; hasUpdate: boolean };

export type PluginDraftSummary = {
  id: string;
  name: string;
  hash: string;
  agentId: string;
  submittedAt: number;
  isUpdate: boolean;
};
export type PluginInheritance = { hasData: boolean; keys: string[]; agents: string[] };
export type PluginDraft = PluginDraftSummary &
  PluginDetails & {
    inherits: PluginInheritance;
    manifest: PluginManifest;
    installed: PluginManifest | null;
    difference: string;
  };

export type ViewToolResult = {
  content: { type: string; text?: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
};
