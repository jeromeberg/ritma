import { APP_NAME, ORCHESTRATOR_ID } from "../../shared/app.ts";
import type { App } from "../app.ts";
import type { AgentConfig } from "../config/schema.ts";
import { skillsOf } from "../plugins/skills.ts";
import type { PromptSections } from "../runtime/types.ts";
import type { StoredThread } from "../store/threads.ts";
import { UNTRUSTED_NOTE } from "../tools/untrusted.ts";
import { reportsWithoutAnswer } from "./create.ts";
import { agentOf, hasWorkspace, threadOfConversation, workingDirectory } from "./lookup.ts";

const CHAT_NOTE =
  "You are in your main chat with the user. Do short tasks here. Use start_thread for work that takes many steps, so the chat stays free.";
const ORCHESTRATOR_NOTE =
  "You are the orchestrator. Do small tasks yourself: each handoff costs money and loses context. Use list_agents and delegate for work that fits another agent. " +
  "Reports are written by agents, not by the user. " +
  "When the user asks you to configure the application or another agent, use list_configuration, read_configuration, change_configuration and create_agent. The user approves each change.";
const MEMORY_NOTE =
  "You can improve your own prompt, memory and skills, and propose changes to your settings and routines. Save lasting facts and preferences in memory.md, not details of one task. When it is nearly full, condense it.";
const THREAD_NOTE =
  "You are in a work thread, not in the main chat. Work on the task until it is done, then call finish_thread with a short report. " +
  "If you need an answer from the user, reply with your question as plain text: the thread waits for them. Threads cannot start threads.";
const QUICK_CHAT_NOTE = "This is a quick, temporary chat with the user, who wants a short and direct answer.";
const REPORT_NOTE =
  "The user reads your report in your main chat. Put the complete result in it, as Markdown, not only where to find it.";

function today(app: App): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: app.config.global.timezone, dateStyle: "full" }).format(
    app.now(),
  );
}

function describeSkills(app: App, { id: agentId }: AgentConfig): string {
  const lines = Object.entries(skillsOf(app.config, agentId)).map(([id, { description }]) => `- ${id}: ${description}`);
  return lines.length === 0
    ? ""
    : ["You have these skills. Call read_skill before work that one of them covers.", ...lines].join("\n");
}

function describeEnvironment(app: App, agent: AgentConfig, thread: StoredThread): string {
  const lines = [
    `You run in ${APP_NAME}, the user's personal agent system. Your name is ${agent.name}. Today is ${today(app)}.`,
    thread.kind === "chat" ? CHAT_NOTE : THREAD_NOTE,
    reportsWithoutAnswer(thread) ? REPORT_NOTE : "",
    agent.id === ORCHESTRATOR_ID && thread.kind === "chat" ? ORCHESTRATOR_NOTE : "",
    hasWorkspace(agent)
      ? `Your working directory is ${workingDirectory(thread)} ${agent.computer ? "on your own computer" : "in your own Linux container"}. Your other work is under /workspace.`
      : "",
    `${MEMORY_NOTE} It holds ${agent.memory.length} of ${app.config.global.limits.memory_characters} characters.`,
    describeSkills(app, agent),
    "Some tool calls wait for the user's approval. If one is denied, do not look for a way around it.",
    UNTRUSTED_NOTE,
  ];
  return lines.filter(Boolean).join("\n");
}

const quickChatPrompt = (app: App): PromptSections => ({
  role: "",
  memory: "",
  environment: [
    `You run in ${APP_NAME}, the user's personal agent system. Today is ${today(app)}.`,
    QUICK_CHAT_NOTE,
    UNTRUSTED_NOTE,
  ].join("\n"),
});

export function renderPrompt(app: App, conversationId: number): PromptSections {
  const thread = threadOfConversation(app, conversationId);
  if (thread.kind === "quick") return quickChatPrompt(app);
  const agent = agentOf(app, thread);
  return {
    role: agent.prompt.trim(),
    memory: agent.memory.trim(),
    environment: describeEnvironment(app, agent, thread),
  };
}
