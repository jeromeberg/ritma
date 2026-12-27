import { simplify } from "./simplify.ts";
import type { Thread, ThreadKind } from "./types.ts";

export const MIN_SEARCH_LENGTH = 2;
export const MAX_SEARCH_LENGTH = 200;

export type SnippetPart = { text: string; isMatch: boolean };
export type ThreadMatch = Pick<Thread, "id" | "agentId" | "title" | "createdAt">;
export type MessageMatch = {
  id: number;
  threadId: string;
  agentId: string;
  kind: ThreadKind;
  title: string;
  at: number | null;
  snippet: SnippetPart[];
};
export type SearchResults = { threads: ThreadMatch[]; messages: MessageMatch[] };

export function matcherOf(query: string): (text: string) => boolean {
  const words = simplify(query).split(/\s+/).filter(Boolean);
  return (text) => {
    const simplified = simplify(text);
    return words.every((word) => simplified.includes(word));
  };
}
