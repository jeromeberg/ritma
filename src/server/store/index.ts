import { createApprovalStore } from "./approvals.ts";
import { createBookmarkStore } from "./bookmarks.ts";
import { openDatabase } from "./database.ts";
import { createEventStore } from "./events.ts";
import { createRoutineCheckStore } from "./routineChecks.ts";
import { createSearchStore } from "./search.ts";
import { createThreadStore } from "./threads.ts";
import { createUsageStore } from "./usage.ts";

export function openStore(path: string) {
  const database = openDatabase(path);
  return {
    threads: createThreadStore(database),
    approvals: createApprovalStore(database),
    usage: createUsageStore(database),
    bookmarks: createBookmarkStore(database),
    events: createEventStore(database),
    routineChecks: createRoutineCheckStore(database),
    search: createSearchStore(database),
    close: () => database.close(),
  };
}

export type Store = ReturnType<typeof openStore>;
