import { z } from "zod";
import { GLOBAL_FILE } from "../../shared/configFiles.ts";
import { agentAuthor } from "../config/author.ts";
import { AGENT_FILES, type AgentFile, isSkillFile, skillFile } from "../config/load.ts";
import type { ConfigStore } from "../config/store.ts";
import { applyEdit, describeEdit, type TextEdit } from "../config/textEdit.ts";
import { type NewAgent, newAgentSchema } from "../newAgent.ts";
import type { AgentTool } from "../../shared/agents.ts";
import type { ToolDefinition } from "../runtime/types.ts";
import { builtinTool } from "./define.ts";
import { textEditFields } from "./textEditFields.ts";

type Target = { agentId: string; file: AgentFile } | "global";
type ConfigurationAccess = {
  config: ConfigStore;
  agentId: string;
  newAgentTools(): AgentTool[];
  createAgent(agent: NewAgent, author: string): Promise<{ id: string }>;
};

const ID = "[a-z0-9][a-z0-9-]{0,29}";
const AGENT_PATH = new RegExp(
  `^agents/(${ID})/(agent\\.yaml|prompt\\.md|memory\\.md|routines\\.yaml|skills/${ID}\\.md)$`,
);
const path = z.string().describe('"config.yaml", or for example "agents/coder/agent.yaml", from list_configuration');

function parseTarget(config: ConfigStore, text: string): Target {
  if (text === GLOBAL_FILE) return "global";
  const [, agentId = "", file = ""] = AGENT_PATH.exec(text) ?? [];
  if (!config.agents.has(agentId))
    throw new Error(`${text} is not a configuration file. Use a path from list_configuration.`);
  return { agentId, file: file as AgentFile };
}

function listPaths(config: ConfigStore): string[] {
  const ofAgent = ([id, { skills }]: [string, { skills: object }]) =>
    [...AGENT_FILES, ...Object.keys(skills).map(skillFile)].map((file) => `agents/${id}/${file}`);
  return [GLOBAL_FILE, ...[...config.agents].flatMap(ofAgent)];
}

const currentText = (config: ConfigStore, target: Target) =>
  target === "global" ? config.readGlobalFile() : config.readFile(target.agentId, target.file);

function readTarget(config: ConfigStore, target: Target, ownId: string): string {
  if (target !== "global" && target.file === "memory.md" && target.agentId !== ownId)
    throw new Error("Another agent's memory is private. Use read_agent_memory, which asks the user.");
  return currentText(config, target);
}

function editTarget(config: ConfigStore, target: Target, edit: TextEdit, author: string): Promise<void> {
  const change = (current: string) => applyEdit(current, edit);
  return target === "global"
    ? config.editGlobalFile(change, author)
    : config.editFile(target.agentId, target.file, change, author);
}

export function configurationTools({
  config,
  agentId,
  newAgentTools,
  createAgent,
}: ConfigurationAccess): ToolDefinition[] {
  const author = agentAuthor(agentId);
  return [
    builtinTool({
      name: "list_configuration",
      description: "List all configuration files of this application: config.yaml and the files of every agent.",
      parameters: z.object({}),
      effect: "none",
      repeatable: true,
      execute: async () => ({ text: listPaths(config).join("\n") }),
    }),
    builtinTool({
      name: "read_configuration",
      description: "Read one configuration file of this application or of any agent.",
      parameters: z.object({ path }),
      effect: "none",
      repeatable: true,
      execute: async (args) => ({ text: readTarget(config, parseTarget(config, args.path), agentId) || "(empty)" }),
    }),
    builtinTool({
      name: "read_agent_memory",
      description: "Read another agent's memory. It is private, so the user must approve it.",
      parameters: z.object({ agent: z.string().describe("The agent's id") }),
      effect: "none",
      repeatable: true,
      alwaysAsks: true,
      async execute({ agent }) {
        const found = config.agents.get(agent);
        if (!found) throw new Error(`There is no agent ${agent}`);
        return { text: found.memory || "(empty)" };
      },
    }),
    builtinTool({
      name: "change_configuration",
      description:
        "Change one configuration file of this application or of any agent by replacing one exact piece of text. The user sees the difference and must approve it. " +
        "config.yaml holds providers, connectors, plugins that are turned off, web search, time zone and limits. agents/<id>/ holds agent.yaml, prompt.md, memory.md, routines.yaml and skills/<skill-id>.md. " +
        "To create a skill or fill an empty file, leave old_text empty. Keys belong in secrets.env, which only the user can edit: write only the variable's name.",
      parameters: z.object({ path, ...textEditFields }),
      effect: "outside",
      repeatable: false,
      alwaysAsks: true,
      describeCall: ({ path: file, ...edit }) =>
        describeEdit(file, () => currentText(config, parseTarget(config, file)), edit),
      async execute({ path: file, ...edit }) {
        await editTarget(config, parseTarget(config, file), edit, author);
        return { text: `${file} was changed.` };
      },
    }),
    builtinTool({
      name: "delete_agent_skill",
      description: "Delete a skill of any agent. The user must approve it.",
      parameters: z.object({ path: z.string().describe("For example agents/coder/skills/release.md") }),
      effect: "outside",
      repeatable: false,
      alwaysAsks: true,
      async execute({ path: file }) {
        const target = parseTarget(config, file);
        if (target === "global" || !isSkillFile(target.file)) throw new Error(`${file} is not a skill`);
        await config.removeSkill(target.agentId, target.file, author);
        return { text: `${file} was deleted.` };
      },
    }),
    builtinTool({
      name: "create_agent",
      description:
        "Create a new permanent agent with its own chat, files, memory and tools. The user must approve it. Change its other settings afterwards with change_configuration.",
      parameters: newAgentSchema,
      effect: "outside",
      repeatable: false,
      alwaysAsks: true,
      describeCall: ({ tools }) => (tools ? "" : `It starts with the tools ${newAgentTools().join(", ")}.`),
      async execute(agent) {
        const { id } = await createAgent(agent, author);
        return { text: `Created the agent ${id}.` };
      },
    }),
  ];
}
