import type { Bookmark } from "../../shared/types.ts";
import { api } from "../api.ts";
import { IconButton } from "../ui/Button.tsx";
import { useAction } from "../useAction.ts";

export function BookmarkButton({
  threadId,
  messageId,
  bookmark,
}: {
  threadId: string;
  messageId: number;
  bookmark: Bookmark | undefined;
}) {
  const { busy, error, run } = useAction();
  const toggle = () => run(() => (bookmark ? api.removeBookmark(bookmark.id) : api.addBookmark(threadId, messageId)));
  const label = error || (bookmark ? "Remove bookmark" : "Bookmark");
  return (
    <IconButton
      icon="bookmark"
      label={label}
      aria-pressed={bookmark !== undefined}
      disabled={busy}
      onClick={toggle}
      className="shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 aria-pressed:text-tone aria-pressed:opacity-100 aria-pressed:[&>svg]:fill-current pointer-coarse:opacity-60"
    />
  );
}
