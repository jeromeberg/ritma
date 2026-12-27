import type { Approval, Bookmark, LiveState, Message } from "../../shared/types.ts";
import { Markdown } from "../Markdown.tsx";
import { Button } from "../ui/Button.tsx";
import { useAction } from "../useAction.ts";
import type { Transcript } from "../useEvents.ts";
import { BookmarkButton } from "./BookmarkButton.tsx";
import { ASSISTANT, ErrorText, Folded, MessageItem, type RenderCall } from "./MessageItem.tsx";
import { ToolCall, type ToolResult } from "./ToolCall.tsx";
import { useStickToBottom, useTargetMessage } from "./useScrolling.ts";

type Props = {
  transcript: Transcript;
  approvals: Approval[];
  bookmarks: Bookmark[];
  canBookmark: boolean;
  targetMessage: number | null;
  onLoadEarlier: (until?: number) => Promise<void>;
};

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
  canBookmark,
  threadId,
  renderCall,
}: {
  message: Message;
  isTarget: boolean;
  bookmark: Bookmark | undefined;
  canBookmark: boolean;
  threadId: string;
  renderCall: RenderCall;
}) {
  const hasBookmark = canBookmark && (message.type === "user" || message.type === "assistant") && message.text !== "";
  const isYours = message.type === "user" && message.source === "user";
  return (
    <div
      id={`message-${message.id}`}
      className={`group flex items-start gap-1 rounded-xl ${isYours ? "flex-row-reverse" : ""} ${isTarget ? "outline-2 outline-offset-8 outline-tone" : ""}`}
    >
      <MessageItem threadId={threadId} message={message} renderCall={renderCall} />
      {hasBookmark && <BookmarkButton threadId={threadId} messageId={message.id} bookmark={bookmark} />}
    </div>
  );
}

export function Conversation({ transcript, approvals, bookmarks, canBookmark, targetMessage, onLoadEarlier }: Props) {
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
            canBookmark={canBookmark}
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
