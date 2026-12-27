import type { AppState } from "../shared/types.ts";
import { api } from "./api.ts";
import { useLoaded } from "./useLoaded.ts";

export function useOpenThread(state: AppState | undefined, threadId: string | undefined) {
  const listed = state && [...state.threads, ...state.quickChats].find(({ id }) => id === threadId);
  const unlistedId = state && !listed ? threadId : undefined;
  const { data, error, loading } = useLoaded(async () => unlistedId && api.thread(unlistedId), unlistedId);
  const loaded = data && data.id === threadId ? data : undefined;
  const thread = listed ?? loaded;
  return { thread, isLoading: unlistedId !== undefined && !thread && (loading || !error) };
}
