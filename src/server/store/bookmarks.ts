import type { DatabaseSync } from "node:sqlite";
import type { Bookmark } from "../../shared/types.ts";

export function createBookmarkStore(database: DatabaseSync) {
  return {
    add({ threadId, messageId, messageAt, excerpt, createdAt }: Omit<Bookmark, "id">) {
      database
        .prepare(
          "INSERT OR IGNORE INTO bookmarks (thread_id, message_id, message_at, excerpt, created_at) VALUES (?, ?, ?, ?, ?)",
        )
        .run(threadId, messageId, messageAt, excerpt, createdAt);
    },
    setMessageTime(id: number, messageAt: number) {
      database.prepare("UPDATE bookmarks SET message_at = ? WHERE id = ?").run(messageAt, id);
    },
    remove(id: number) {
      database.prepare("DELETE FROM bookmarks WHERE id = ?").run(id);
    },
    all: (): Bookmark[] =>
      database
        .prepare("SELECT * FROM bookmarks ORDER BY created_at DESC, id DESC")
        .all()
        .map((row) => ({
          id: row.id as number,
          threadId: row.thread_id as string,
          messageId: row.message_id as number,
          messageAt: row.message_at as number | null,
          excerpt: row.excerpt as string,
          createdAt: row.created_at as number,
        })),
  };
}
