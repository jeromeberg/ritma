import type { DatabaseSync } from "node:sqlite";
import type { MessageMatch, SnippetPart, ThreadMatch } from "../../shared/search.ts";
import type { ThreadKind } from "../../shared/types.ts";

export type IndexedMessage = { id: number; at: number | null; text: string };

const SNIPPET_WORDS = 24;
const MAX_PART_LENGTH = 200;
const MATCH_START = "\u0002";
const MATCH_END = "\u0003";

const toPart = (text: string, isMatch: boolean): SnippetPart => ({
  text: text.length > MAX_PART_LENGTH ? `${text.slice(0, MAX_PART_LENGTH)}…` : text,
  isMatch,
});

function toSnippet(marked: string): SnippetPart[] {
  const [before = "", ...rest] = marked.replace(/\s+/g, " ").split(MATCH_START);
  const parts = rest.flatMap((part) => {
    const [match = "", after = ""] = part.split(MATCH_END);
    return [toPart(match, true), toPart(after, false)];
  });
  return [toPart(before, false), ...parts].filter(({ text }) => text !== "");
}

function toExpression(query: string): string {
  const words = query.split(/[\s\p{Cc}]+/u).filter((word) => /[\p{L}\p{N}]/u.test(word));
  return words.length === 0 ? "" : `${words.map((word) => `"${word.replaceAll('"', '""')}"`).join(" AND ")} *`;
}

export function createSearchStore(database: DatabaseSync) {
  const insertAll = (threadId: string, messages: IndexedMessage[]) => {
    const insert = database.prepare("INSERT INTO message_search (rowid, text, thread_id, at) VALUES (?, ?, ?, ?)");
    for (const { id, at, text } of messages) insert.run(id, text, threadId, at);
  };

  return {
    newestIndexed: (threadId: string) =>
      database.prepare("SELECT newest_indexed FROM threads WHERE id = ?").get(threadId)?.newest_indexed as number,
    threadsToIndex: () =>
      database
        .prepare("SELECT id FROM threads WHERE conversation_id IS NOT NULL ORDER BY rowid DESC")
        .all()
        .map(({ id }) => id as string),
    add(threadId: string, messages: IndexedMessage[], newest: number) {
      database.exec("BEGIN IMMEDIATE");
      try {
        insertAll(threadId, messages);
        database.prepare("UPDATE threads SET newest_indexed = ? WHERE id = ?").run(newest, threadId);
        database.exec("COMMIT");
      } catch (error) {
        if (database.isTransaction) database.exec("ROLLBACK");
        throw error;
      }
    },
    messages(query: string, limit: number): MessageMatch[] {
      const expression = toExpression(query);
      if (!expression) return [];
      return database
        .prepare(
          `SELECT found.*, threads.agent_id, threads.kind, threads.title
           FROM (
             SELECT rowid AS id, thread_id, at, snippet(message_search, 0, ?, ?, '…', ?) AS snippet
             FROM message_search WHERE message_search MATCH ? ORDER BY rowid DESC LIMIT ?
           ) AS found JOIN threads ON threads.id = found.thread_id ORDER BY found.id DESC`,
        )
        .all(MATCH_START, MATCH_END, SNIPPET_WORDS, expression, limit)
        .map((row) => ({
          id: row.id as number,
          threadId: row.thread_id as string,
          agentId: row.agent_id as string,
          kind: row.kind as ThreadKind,
          title: row.title as string,
          at: row.at as number | null,
          snippet: toSnippet(row.snippet as string),
        }));
    },
    workThreads: (): ThreadMatch[] =>
      database
        .prepare("SELECT id, agent_id, title, created_at FROM threads WHERE kind = 'work' ORDER BY rowid DESC")
        .all()
        .map((row) => ({
          id: row.id as string,
          agentId: row.agent_id as string,
          title: row.title as string,
          createdAt: row.created_at as number,
        })),
  };
}
