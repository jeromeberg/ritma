import { useDeferredValue, useRef } from "react";
import type { Bookmark } from "../../shared/types.ts";
import { api } from "../api.ts";
import { useLoaded } from "../useLoaded.ts";

export function useBookmarkedMessages(bookmarks: Bookmark[]) {
  const newest = useRef(0);
  newest.current = Math.max(newest.current, bookmarks[0]?.createdAt ?? 0);
  const { data, error } = useLoaded(api.bookmarkedMessages, newest.current);
  return { messages: useDeferredValue(data), error };
}
