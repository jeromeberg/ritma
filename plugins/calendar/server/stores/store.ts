import type { Range } from "../ics/occurrences.ts";

export type StoredFile = { name: string; data: string; version?: string };
export type Store = {
  list(range: Range): Promise<StoredFile[]>;
  get(name: string): Promise<StoredFile>;
  create(name: string, data: string): Promise<void>;
  replace(file: StoredFile, data: string): Promise<void>;
  remove(file: StoredFile): Promise<void>;
};

export const GONE = "This event is no longer in the calendar.";
