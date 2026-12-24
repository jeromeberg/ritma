import type { AgentSummary, AppState, Bookmark } from "../../shared/types.ts";
import { api } from "../api.ts";
import { Avatar } from "../Avatar.tsx";
import { formatTime } from "../format.ts";
import { IconButton } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import { EmptyNote, ErrorNote } from "../ui/Notes.tsx";
import { Page } from "../ui/Page.tsx";
import { useAction } from "../useAction.ts";
import { messageLink } from "../useLocation.ts";

type Origin = { agent: AgentSummary | undefined; place: string };

function originOf(state: AppState, { threadId }: Bookmark): Origin {
  const thread = state.threads.find((each) => each.id === threadId);
  const agent = state.agents.find((each) => each.id === thread?.agentId);
  if (!thread) return { agent, place: "Older thread" };
  return { agent, place: thread.kind === "chat" ? (agent?.name ?? thread.agentId) : thread.title };
}

function BookmarkRow({ bookmark, origin: { agent, place } }: { bookmark: Bookmark; origin: Origin }) {
  const { busy, error, run } = useAction();
  return (
    <li data-color={agent?.color} className="flex items-start gap-3 py-4 first:pt-0">
      {agent ? (
        <Avatar {...agent} />
      ) : (
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-sunken text-muted">
          <Icon name="bookmark" />
        </span>
      )}
      <div className="grid min-w-0 flex-1 gap-1">
        <a
          className="wrap-anywhere hover:text-tone hover:underline"
          href={messageLink(bookmark.threadId, bookmark.messageId)}
        >
          {bookmark.excerpt}
        </a>
        <p className="text-xs text-muted">
          {place}
          {bookmark.messageAt !== null && `, ${formatTime(bookmark.messageAt)}`}
        </p>
        <ErrorNote>{error}</ErrorNote>
      </div>
      <IconButton
        icon="trash"
        label="Remove bookmark"
        disabled={busy}
        onClick={() => run(() => api.removeBookmark(bookmark.id))}
      />
    </li>
  );
}

export function BookmarksView({ state }: { state: AppState }) {
  return (
    <Page title="Bookmarks">
      {state.bookmarks.length === 0 ? (
        <EmptyNote>Bookmark a message in a chat to find it here again.</EmptyNote>
      ) : (
        <ul className="divide-y divide-line">
          {state.bookmarks.map((bookmark) => (
            <BookmarkRow key={bookmark.id} bookmark={bookmark} origin={originOf(state, bookmark)} />
          ))}
        </ul>
      )}
    </Page>
  );
}
