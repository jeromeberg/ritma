import type { Provider, TranscriptContext } from "@earendil-works/pi-ai";
import {
  fauxAssistantMessage,
  fauxProvider,
  type FauxResponseFactory,
  fauxText,
  fauxToolCall,
} from "@earendil-works/pi-ai/providers/faux";
import { getCurrentSystemPrompt, getCurrentTools } from "@earendil-works/pi-ai/utils/transcript";
import { textOf } from "./messages.ts";

export const SCRIPTED_MODEL = "scripted/test";

type ScriptedMessage = { role: string; text: string; toolName?: string; isError?: boolean };
export type ScriptedRequest = { system: string; tools: string[]; messages: ScriptedMessage[]; thinking: string };
type ScriptedReply = { text?: string; calls?: { name: string; arguments: Record<string, unknown> }[]; error?: string };
export type Script = (request: ScriptedRequest, signal: AbortSignal) => ScriptedReply | Promise<ScriptedReply>;

function toRequest({ messages }: TranscriptContext, thinking: string): ScriptedRequest {
  return {
    thinking,
    system: getCurrentSystemPrompt(messages),
    tools: getCurrentTools(messages).map((tool) => tool.name),
    messages: messages.flatMap((message): ScriptedMessage[] => {
      if (message.role === "system") return [];
      const text = textOf(message.content as never);
      return message.role === "toolResult"
        ? [{ role: message.role, text, toolName: message.toolName, isError: message.isError }]
        : [{ role: message.role, text }];
    }),
  };
}

function toAssistantMessage({ text, calls = [], error }: ScriptedReply) {
  if (error) return fauxAssistantMessage("", { stopReason: "error", errorMessage: error });
  const content = [
    ...(text ? [fauxText(text)] : []),
    ...calls.map((call) => fauxToolCall(call.name, call.arguments as never)),
  ];
  return fauxAssistantMessage(content, { stopReason: calls.length > 0 ? "toolUse" : "stop" });
}

export function createScriptedProvider(script: Script, tokensPerSecond?: number): Provider {
  const faux = fauxProvider({
    provider: "scripted",
    models: [{ id: "test", reasoning: true }],
    ...(tokensPerSecond === undefined ? {} : { tokensPerSecond }),
  });
  const respond: FauxResponseFactory = async (context, options) => {
    faux.appendResponses([respond]);
    return toAssistantMessage(
      await script(toRequest(context, options?.reasoning ?? "off"), options?.signal ?? new AbortController().signal),
    );
  };
  faux.setResponses(Array.from({ length: 50 }, () => respond));
  return faux.provider;
}
