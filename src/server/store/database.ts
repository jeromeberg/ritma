import { DatabaseSync } from "node:sqlite";

const MIGRATIONS = [
  `
  CREATE TABLE threads (
    id TEXT PRIMARY KEY,
    agent_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    task TEXT NOT NULL,
    origin TEXT NOT NULL UNIQUE,
    created_by_thread TEXT,
    conversation_id INTEGER UNIQUE,
    model TEXT,
    status TEXT NOT NULL,
    outcome TEXT,
    report TEXT,
    needs_you TEXT,
    cost_allowance REAL NOT NULL,
    created_at INTEGER NOT NULL,
    started_at INTEGER,
    finished_at INTEGER
  );
  CREATE INDEX threads_by_agent ON threads (agent_id, status);

  CREATE TABLE approvals (
    id INTEGER PRIMARY KEY,
    thread_id TEXT NOT NULL REFERENCES threads (id),
    call_task_id INTEGER NOT NULL UNIQUE,
    call_id TEXT NOT NULL,
    tool TEXT NOT NULL,
    arguments TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    decided_at INTEGER
  );
  CREATE INDEX approvals_by_status ON approvals (status, thread_id);

  CREATE TABLE usage (
    id INTEGER PRIMARY KEY,
    thread_id TEXT NOT NULL REFERENCES threads (id),
    agent_id TEXT NOT NULL,
    at INTEGER NOT NULL,
    month TEXT NOT NULL,
    model TEXT NOT NULL,
    input INTEGER NOT NULL,
    output INTEGER NOT NULL,
    cache_read INTEGER NOT NULL,
    cache_write INTEGER NOT NULL,
    dollars REAL,
    estimate REAL NOT NULL
  );
  CREATE INDEX usage_by_thread ON usage (thread_id);
  CREATE INDEX usage_by_month ON usage (agent_id, month);

  CREATE TABLE events (
    id INTEGER PRIMARY KEY,
    thread_id TEXT NOT NULL REFERENCES threads (id),
    at INTEGER NOT NULL,
    type TEXT NOT NULL,
    data TEXT NOT NULL
  );
  CREATE INDEX events_by_thread ON events (thread_id);
  `,
  `
  ALTER TABLE threads ADD COLUMN not_before INTEGER;
  ALTER TABLE threads ADD COLUMN night INTEGER NOT NULL DEFAULT 0;

  CREATE TABLE routine_checks (
    agent_id TEXT NOT NULL,
    routine_id TEXT NOT NULL,
    checked_at INTEGER NOT NULL,
    PRIMARY KEY (agent_id, routine_id)
  );
  `,
  `ALTER TABLE approvals ADD COLUMN detail TEXT NOT NULL DEFAULT ''`,
  `
  CREATE TABLE bookmarks (
    id INTEGER PRIMARY KEY,
    thread_id TEXT NOT NULL REFERENCES threads (id),
    message_id INTEGER NOT NULL,
    excerpt TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    UNIQUE (thread_id, message_id)
  );
  `,
  `ALTER TABLE bookmarks ADD COLUMN message_at INTEGER`,
  `
  ALTER TABLE threads ADD COLUMN queue TEXT;
  CREATE INDEX threads_by_queue ON threads (queue, status) WHERE queue IS NOT NULL;
  `,
  `
  ALTER TABLE threads ADD COLUMN newest_indexed INTEGER NOT NULL DEFAULT 0;
  CREATE VIRTUAL TABLE message_search USING fts5 (
    text, thread_id UNINDEXED, at UNINDEXED, tokenize = 'unicode61 remove_diacritics 2', prefix = '2 3'
  );
  `,
  `ALTER TABLE threads ADD COLUMN thinking TEXT`,
  `ALTER TABLE threads ADD COLUMN parked INTEGER NOT NULL DEFAULT 0`,
];

function applyMigrations(database: DatabaseSync) {
  const { user_version: version } = database.prepare("PRAGMA user_version").get() as { user_version: number };
  if (version > MIGRATIONS.length)
    throw new Error(
      "The database was written by a newer version of this application. Update the application to open it.",
    );
  MIGRATIONS.slice(version).forEach((sql) => database.exec(sql));
  database.exec(`PRAGMA user_version = ${MIGRATIONS.length}`);
}

function migrate(database: DatabaseSync) {
  database.exec("BEGIN IMMEDIATE");
  try {
    applyMigrations(database);
    database.exec("COMMIT");
  } catch (error) {
    if (database.isTransaction) database.exec("ROLLBACK");
    throw error;
  }
}

export function openDatabase(path: string): DatabaseSync {
  const database = new DatabaseSync(path);
  try {
    database.exec("PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    migrate(database);
    return database;
  } catch (error) {
    database.close();
    throw error;
  }
}
