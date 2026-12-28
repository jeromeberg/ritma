import type { AgentSummary, Bookmark, Message } from "../../shared/types.ts";
import { api } from "../api.ts";
import { Avatar } from "../Avatar.tsx";
import { MessageItem } from "../chat/MessageItem.tsx";
import { formatTime } from "../format.ts";
import { IconButton } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import { ErrorNote } from "../ui/Notes.tsx";
import { useAction } from "../useAction.ts";
import { messageLink } from "../useLocation.ts";
import { CutContent } from "./CutContent.tsx";

export type Origin = { agent: AgentSummary | undefined; place: string };
type Props = { bookmark: Bookmark; message: Message | null; origin: Origin };

const renderNoCall = () => null;

function Picture({ agent }: { agent: AgentSummary | undefined }) {
  if (agent) return <Avatar {...agent} />;
  return (
    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-sunken text-muted">
      <Icon name="bookmark" />
    </span>
  );
}

function BookmarkedText({ bookmark, message }: Omit<Props, "origin">) {
  if (!message) return <p className="wrap-anywhere">{bookmark.excerpt}</p>;
  const isYours = message.type === "user" && message.source === "user";
  return (
    <CutContent>
      <div className={`flex ${isYours ? "flex-row-reverse" : ""}`}>
        <MessageItem threadId={bookmark.threadId} message={message} renderCall={renderNoCall} />
      </div>
    </CutContent>
  );
}

export function BookmarkRow({ bookmark, message, origin: { agent, place } }: Props) {
  const { busy, error, run } = useAction();
  return (
    <li data-color={agent?.color} className="flex items-start gap-3 py-5 first:pt-0">
      <Picture agent={agent} />
      <div className="grid min-w-0 flex-1 gap-2 *:min-w-0">
        <BookmarkedText bookmark={bookmark} message={message} />
        <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted">
          <span className="wrap-anywhere">
            {place}
            {bookmark.messageAt !== null && `, ${formatTime(bookmark.messageAt)}`}
          </span>
          <a
            href={messageLink(bookmark.threadId, bookmark.messageId)}
            className="inline-flex items-center font-medium text-tone hover:underline max-md:min-h-10"
          >
            Open in chat
          </a>
        </p>
        <ErrorNote>{error}</ErrorNote>
      </div>
      <IconButton
        icon="bookmark"
        label="Remove bookmark"
        className="shrink-0 text-tone [&>svg]:fill-current"
        disabled={busy}
        onClick={() => run(() => api.removeBookmark(bookmark.id))}
      />
    </li>
  );
}
