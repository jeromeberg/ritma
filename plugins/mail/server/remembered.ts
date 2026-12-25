import { createMemory } from "../../common/server/memory.ts";
import type { Folder } from "../shared/protocol.ts";
import type { Listed, ListedPage, ReadMessage } from "./messages.ts";

const MAX_ENTRIES = 2_000;
const MAX_MESSAGES = 100;
const MAX_PAGES = 50;
const MAX_FOLDER_LISTS = 1;

export type Remembered = ReturnType<typeof createRemembered>;

export const createRemembered = () => ({
  entries: createMemory<Listed>(MAX_ENTRIES),
  messages: createMemory<ReadMessage>(MAX_MESSAGES),
  pages: createMemory<ListedPage>(MAX_PAGES),
  folders: createMemory<Folder[]>(MAX_FOLDER_LISTS),
});
