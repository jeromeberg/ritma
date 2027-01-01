import { slugFrom } from "../shared/slug.ts";
import type { ThreadKind } from "../shared/types.ts";
import { api } from "./api.ts";
import {
  BOARD_LINK,
  BOOKMARKS_LINK,
  CONNECTORS_LINK,
  detailsLink,
  generalLink,
  go,
  INBOX_LINK,
  NEW_AGENT_LINK,
  NEW_SKILL_ITEM,
  PLUGINS_LINK,
  ROUTINES_LINK,
  threadLink,
} from "./useLocation.ts";
import { setPrefill } from "./usePrefill.ts";

export type OpenForm = (form: { kind: "thread" } | { kind: "routine"; task: string }) => void;
export type CommandContext = { threadId: string; agentId: string; kind: ThreadKind; busy: boolean; openForm: OpenForm };
export type Confirmation = { text: string; link?: { href: string; label: string } };
type Outcome = Confirmation | void;

export type Command = {
  name: string;
  argument?: string;
  description: string;
  onlyIn?: ThreadKind[];
  run: (argument: string, context: CommandContext) => Outcome | Promise<Outcome>;
};

async function startThread(task: string, { agentId, openForm }: CommandContext): Promise<Outcome> {
  if (!task) return openForm({ kind: "thread" });
  const { id } = await api.createThread({ agentId, title: "", task, model: null, when: { kind: "now" } });
  return { text: "Thread created.", link: { href: threadLink(id), label: "Open it" } };
}

async function remember(text: string, { agentId }: CommandContext): Promise<Outcome> {
  if (!text) return go(detailsLink(agentId, "memory"));
  await api.remember(agentId, text);
  return { text: "Added to memory.", link: { href: detailsLink(agentId, "memory"), label: "See memory" } };
}

function createAgent(name: string) {
  if (name) setPrefill("agent", name);
  go(NEW_AGENT_LINK);
}

async function openSkill(name: string, { agentId }: CommandContext): Promise<Outcome> {
  const id = slugFrom(name);
  if (!id) return go(detailsLink(agentId, "skills"));
  const exists = await api.skill(agentId, id).then(
    () => true,
    () => false,
  );
  if (!exists) setPrefill("skill", id);
  go(detailsLink(agentId, "skills", exists ? id : NEW_SKILL_ITEM));
}

async function clear(_argument: string, { threadId, busy }: CommandContext): Promise<Outcome> {
  if (busy) throw new Error("The agent is working. Stop it first, then clear the chat.");
  await api.clear(threadId);
}

async function stop(_argument: string, { threadId, kind, busy }: CommandContext): Promise<Outcome> {
  const isChat = kind !== "work";
  if (isChat && !busy) throw new Error("The agent is not working.");
  await api.act(threadId, isChat ? "stop" : "cancel");
  return { text: isChat ? "Stopped." : "Thread cancelled." };
}

const WITH_AGENT: ThreadKind[] = ["chat", "work"];

const COMMANDS: Command[] = [
  { name: "thread", argument: "task", description: "Start a thread", onlyIn: WITH_AGENT, run: startThread },
  {
    name: "routine",
    argument: "task",
    description: "Create a routine that runs on a schedule",
    onlyIn: WITH_AGENT,
    run: (task, { openForm }) => openForm({ kind: "routine", task }),
  },
  { name: "agent", argument: "name", description: "Create an agent", run: createAgent },
  {
    name: "remember",
    argument: "text",
    description: "Add something to the agent's memory",
    onlyIn: WITH_AGENT,
    run: remember,
  },
  { name: "skill", argument: "name", description: "Create or edit a skill", onlyIn: WITH_AGENT, run: openSkill },
  {
    name: "clear",
    description: "Forget this conversation. Memory, files and threads stay.",
    onlyIn: ["chat"],
    run: clear,
  },
  { name: "stop", description: "Stop the agent, or cancel this thread", run: stop },
  { name: "board", description: "Open the board of all threads", run: () => go(BOARD_LINK) },
  { name: "inbox", description: "Open the inbox", run: () => go(INBOX_LINK) },
  { name: "routines", description: "Open all routines", run: () => go(ROUTINES_LINK) },
  { name: "plugins", description: "Open plugins", run: () => go(PLUGINS_LINK) },
  { name: "connectors", description: "Open connectors", run: () => go(CONNECTORS_LINK) },
  { name: "bookmarks", description: "Open bookmarks", run: () => go(BOOKMARKS_LINK) },
  {
    name: "details",
    description: "Open this agent's details",
    onlyIn: WITH_AGENT,
    run: (_argument, { agentId }) => go(detailsLink(agentId)),
  },
  { name: "settings", description: "Open general settings", run: () => go(generalLink()) },
];

const availableCommands = (kind: ThreadKind) => COMMANDS.filter(({ onlyIn }) => !onlyIn || onlyIn.includes(kind));

export function matchingCommands(text: string, kind: ThreadKind): Command[] {
  const typed = /^\/([a-z-]*)$/i.exec(text)?.[1]?.toLowerCase();
  return typed === undefined ? [] : availableCommands(kind).filter(({ name }) => name.startsWith(typed));
}

export type ParsedCommand = { name: string; argument: string; command: Command | undefined };

export function parseCommand(text: string, kind: ThreadKind): ParsedCommand | undefined {
  const match = /^\/([a-z-]+)(?:\s+([\s\S]*))?$/i.exec(text);
  if (!match) return undefined;
  const name = match[1]!.toLowerCase();
  return {
    name,
    argument: (match[2] ?? "").trim(),
    command: availableCommands(kind).find((command) => command.name === name),
  };
}
