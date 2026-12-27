import type { ReactNode } from "react";
import type { Approval, Bookmark, LiveState, Message, ToolRequest } from "../../shared/types.ts";
import { formatTime } from "../format.ts";
import { Markdown } from "../Markdown.tsx";
import { Button } from "../ui/Button.tsx";
import { useAction } from "../useAction.ts";
import type { Transcript } from "../useEvents.ts";
import { BookmarkButton } from "./BookmarkButton.tsx";
import { ToolCall, type ToolResult } from "./ToolCall.tsx";
import { UserMessage } from "./UserMessage.tsx";
import { useStickToBottom, useTargetMessage } from "./useScrolling.ts";

type Props = {
  transcript: Transcript;
  approvals: Approval[];
  bookmarks: Bookmark[];
  targetMessage: number | null;
  onLoadEarlier: (until?: number) => Promise<void>;
};
type RenderCall = (call: ToolRequest) => ReactNode;

const ASSISTANT = "grid min-w-0 flex-1 gap-2.5 *:min-w-0";

function Folded({ title, text }: { title: string; text: string }) {
  if (!text) return null;
  return (
    <details className="text-xs text-muted">
      <summary className="w-fit underline decoration-line underline-offset-4 hover:text-ink">{title}</summary>
      <pre className="mt-2 border-l-2 border-line pl-3">{text}</pre>
    </details>
  );
}

function ErrorText({ children }: { children: ReactNode }) {
  return <p className="text-danger wrap-anywhere">{children}</p>;
}

function MessageItem({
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

function LiveItem({ live, renderCall }: { live: LiveState; renderCall: RenderCall }) {
  return (
    <article aria-live="polite" aria-busy="true" className={ASSISTANT}>
      <Folded title="Thinking" text={live.thinking} />
      {live.text && <Markdown text={live.text} />}
      {live.calls.map(renderCall)}
      {live.retryError && <ErrorText>Trying again after: {live.retryError}</ErrorText>}
      {!live.text && live.tools.length === 0 && <span className="animate-pulse text-muted">Working</span>}
    </article>
  );
}

const isShown = ({ type }: Message) => type !== "tool" && type !== "prompt";

function Entry({
  message,
  isTarget,
  bookmark,
  threadId,
  renderCall,
}: {
  message: Message;
  isTarget: boolean;
  bookmark: Bookmark | undefined;
  threadId: string;
  renderCall: RenderCall;
}) {
  const canBookmark = (message.type === "user" || message.type === "assistant") && message.text !== "";
  const isYours = message.type === "user" && message.source === "user";
  return (
    <div
      id={`message-${message.id}`}
      className={`group flex items-start gap-1 rounded-xl ${isYours ? "flex-row-reverse" : ""} ${isTarget ? "outline-2 outline-offset-8 outline-tone" : ""}`}
    >
      <MessageItem threadId={threadId} message={message} renderCall={renderCall} />
      {canBookmark && <BookmarkButton threadId={threadId} messageId={message.id} bookmark={bookmark} />}
    </div>
  );
}

export function Conversation({ transcript, approvals, bookmarks, targetMessage, onLoadEarlier }: Props) {
  const { threadId, messages, live, hasEarlier } = transcript;
  const { container, onScroll } = useStickToBottom(transcript, targetMessage);
  const earlier = useAction();
  useTargetMessage(targetMessage, transcript, (until) => void earlier.run(() => onLoadEarlier(until)));
  const results = new Map(
    messages
      .filter((message): message is ToolResult => message.type === "tool")
      .map((result) => [result.callId, result]),
  );
  const renderCall: RenderCall = (call) => (
    <ToolCall
      key={call.callId}
      call={call}
      result={results.get(call.callId)}
      live={live.tools.find((tool) => tool.callId === call.callId)}
      approval={approvals.find((approval) => approval.callId === call.callId)}
    />
  );
  return (
    <div
      ref={container}
      onScroll={onScroll}
      tabIndex={-1}
      className="relative min-h-0 flex-1 overflow-y-auto outline-none"
    >
      <div className="mx-auto grid w-full max-w-184 gap-5 px-4 py-6">
        {hasEarlier && (
          <Button
            variant="quiet"
            disabled={earlier.busy}
            onClick={() => earlier.run(onLoadEarlier)}
            className="justify-self-center"
          >
            Load earlier messages
          </Button>
        )}
        {messages.filter(isShown).map((message) => (
          <Entry
            key={message.id}
            message={message}
            threadId={threadId}
            isTarget={message.id === targetMessage}
            bookmark={bookmarks.find((bookmark) => bookmark.messageId === message.id)}
            renderCall={renderCall}
          />
        ))}
        {live.busy && <LiveItem live={live} renderCall={renderCall} />}
        {live.queued.map((text, index) => (
          <article
            key={index}
            title="Waiting to be read"
            className="max-w-[85%] justify-self-end rounded-2xl border border-dashed border-tone px-4 py-2.5 whitespace-pre-wrap text-muted wrap-anywhere"
          >
            {text}
          </article>
        ))}
      </div>
    </div>
  );
}
