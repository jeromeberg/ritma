import type { ReactNode } from "react";
import type { Message, ToolRequest } from "../../shared/types.ts";
import { formatTime } from "../format.ts";
import { Markdown } from "../Markdown.tsx";
import { UserMessage } from "./UserMessage.tsx";

export type RenderCall = (call: ToolRequest) => ReactNode;

export const ASSISTANT = "grid min-w-0 flex-1 gap-2.5 *:min-w-0";

export function Folded({ title, text }: { title: string; text: string }) {
  if (!text) return null;
  return (
    <details className="text-xs text-muted">
      <summary className="w-fit underline decoration-line underline-offset-4 hover:text-ink">{title}</summary>
      <pre className="mt-2 border-l-2 border-line pl-3">{text}</pre>
    </details>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return <p className="text-danger wrap-anywhere">{children}</p>;
}

export function MessageItem({
  threadId,
  message,
  renderCall,
}: {
  threadId: string;
  message: Message;
  renderCall: RenderCall;
}) {
  const time = message.at === null ? "" : formatTime(message.at);
  switch (message.type) {
    case "user":
      if (message.source === "user") return <UserMessage threadId={threadId} message={message} time={time} />;
      return (
        <article title={time} className="min-w-0 flex-1 rounded-xl bg-sunken px-4 py-3">
          <Markdown text={message.text} />
        </article>
      );
    case "assistant":
      return (
        <article title={`${time} ${message.model}`} className={ASSISTANT}>
          <Folded title="Thinking" text={message.thinking} />
          {message.text && <Markdown text={message.text} />}
          {message.calls.map(renderCall)}
          {message.error && <ErrorText>{message.error}</ErrorText>}
        </article>
      );
    case "cleared":
      return (
        <p role="separator" className="flex-1 text-center text-xs text-muted">
          Context cleared. The agent no longer sees the messages above.
        </p>
      );
    case "summary":
      return <Folded title="Earlier messages were condensed for the model" text={message.text} />;
    default:
      return null;
  }
}
