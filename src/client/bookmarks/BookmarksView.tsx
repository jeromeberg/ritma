import type { AppState, Bookmark, BookmarkedMessage } from "../../shared/types.ts";
import { EmptyNote, ErrorNote, LoadingNote } from "../ui/Notes.tsx";
import { Page } from "../ui/Page.tsx";
import { BookmarkRow, type Origin } from "./BookmarkRow.tsx";
import { useBookmarkedMessages } from "./useBookmarkedMessages.ts";

function originOf(state: AppState, { threadId }: Bookmark, loaded: BookmarkedMessage | undefined): Origin {
  const thread = state.threads.find((each) => each.id === threadId) ?? loaded?.thread;
  if (!thread) return { agent: undefined, place: "Older thread" };
  const agent = state.agents.find((each) => each.id === thread.agentId);
  return { agent, place: thread.kind === "chat" ? (agent?.name ?? thread.agentId) : thread.title };
}

function BookmarkList({ state }: { state: AppState }) {
  const { messages, error } = useBookmarkedMessages(state.bookmarks);
  if (!messages && !error) return <LoadingNote error="" />;
  const loadedById = new Map(messages?.map((loaded) => [loaded.messageId, loaded]));
  return (
    <>
      <ErrorNote>{error}</ErrorNote>
      <ul className="divide-y divide-line">
        {state.bookmarks.map((bookmark) => {
          const loaded = loadedById.get(bookmark.messageId);
          return (
            <BookmarkRow
              key={bookmark.messageId}
              bookmark={bookmark}
              message={loaded?.message ?? null}
              origin={originOf(state, bookmark, loaded)}
            />
          );
        })}
      </ul>
    </>
  );
}

export function BookmarksView({ state }: { state: AppState }) {
  return (
    <Page title="Bookmarks">
      {state.bookmarks.length === 0 ? (
        <EmptyNote>Bookmark a message in a chat to find it here again.</EmptyNote>
      ) : (
        <BookmarkList state={state} />
      )}
    </Page>
  );
}
