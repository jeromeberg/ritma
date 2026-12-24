import type { AssistantMessage, Message as PiMessage, SystemMessage } from "@earendil-works/pi-ai";
import {
  type ConversationView,
  type EntryRecord,
  type LiveState as PiLiveState,
  ResetEntry,
} from "@earendil-works/pi-durable";
import type { LiveState, Message, ToolRequest } from "../../shared/types.ts";

export const REPORT_ENTRY = "app.report";

type Content = string | readonly { type: string; text?: string }[];
type InboxItem = { mode: string; content?: Content };

export function textOf(content: Content): string {
  if (typeof content === "string") return content;
  return content.map((part) => (part.type === "text" ? (part.text ?? "") : `[${part.type}]`)).join("");
}

function assistantParts(message: Pick<AssistantMessage, "content">) {
  const text: string[] = [];
  const thinking: string[] = [];
  const calls: ToolRequest[] = [];
  for (const part of message.content) {
    if (part.type === "text") text.push(part.text);
    if (part.type === "thinking") thinking.push(part.thinking);
    if (part.type === "toolCall") calls.push({ callId: part.id, name: part.name, arguments: part.arguments });
  }
  return { text: text.join("\n"), thinking: thinking.join("\n"), calls };
}

function userParts(content: Content) {
  if (typeof content === "string") return { text: content, attachments: [], images: 0 };
  const [text = "", ...attachments] = content.flatMap((part) => (part.type === "text" ? [part.text ?? ""] : []));
  return { text, attachments, images: content.filter((part) => part.type === "image").length };
}

function toPromptMessage(message: SystemMessage) {
  return {
    type: "prompt" as const,
    sections: Object.keys(message.sections ?? {}),
    toolsAdded: (message.toolsAdded ?? []).map((tool) => tool.name),
    toolsRemoved: (message.toolsRemoved ?? []).map((tool) => tool.name),
  };
}

function toContent(entry: EntryRecord, message: PiMessage) {
  switch (message.role) {
    case "user":
      if (entry.kind === "pi.compaction") return { type: "summary" as const, text: textOf(message.content) };
      return {
        type: "user" as const,
        ...userParts(message.content),
        source: entry.kind === REPORT_ENTRY ? ("report" as const) : ("user" as const),
      };
    case "assistant":
      return {
        type: "assistant" as const,
        ...assistantParts(message),
        model: `${message.provider}/${message.model}`,
        error: message.errorMessage ?? null,
      };
    case "toolResult":
      return {
        type: "tool" as const,
        callId: message.toolCallId,
        name: message.toolName,
        text: textOf(message.content),
        isError: message.isError,
      };
    case "system":
      return toPromptMessage(message);
  }
}

export function toMessage(entry: EntryRecord): Message[] {
  if (ResetEntry.is(entry)) return [{ id: entry.id, at: null, type: "cleared" }];
  const message = entry.model?.[0];
  if (!message) return [];
  return [{ id: entry.id, at: message.timestamp ?? null, ...toContent(entry, message) }];
}

function queuedTexts(view: ConversationView): string[] {
  const inbox = view.docs["pi.inbox"] as unknown as { items: InboxItem[] } | undefined;
  return (inbox?.items ?? []).flatMap((item) => (item.content === undefined ? [] : [userParts(item.content).text]));
}

export function toLiveState(view: ConversationView): LiveState {
  const live = (view.docs["pi.live"] ?? {}) as unknown as PiLiveState;
  const partial = live.generation?.message
    ? assistantParts(live.generation.message as AssistantMessage)
    : { text: "", thinking: "", calls: [] };
  return {
    busy: live.run !== undefined,
    ...partial,
    tools: (live.tools ?? []).map(({ callId, name, status, output }) => ({
      callId,
      name,
      status,
      output: output ?? "",
    })),
    queued: queuedTexts(view),
    failure: live.runFailure ? { reason: live.runFailure.reason, detail: live.runFailure.detail ?? "" } : null,
    retryError: live.generation?.retry?.error ?? null,
  };
}
