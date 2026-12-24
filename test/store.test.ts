import assert from "node:assert/strict";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { openDatabase } from "../src/server/store/database.ts";
import { createDataDirectory } from "./support/app.ts";

function versionOf(path: string): unknown {
  const database = new DatabaseSync(path);
  const { user_version: version } = database.prepare("PRAGMA user_version").get()!;
  database.close();
  return version;
}

test("a database of a newer version is refused and left as it is", (t) => {
  const path = join(createDataDirectory(t, { agents: {} }), "newer.sqlite");
  const newer = new DatabaseSync(path);
  newer.exec("PRAGMA user_version = 99");
  newer.close();
  assert.throws(() => openDatabase(path), /newer version/);
  assert.equal(versionOf(path), 99);
});

test("a migration that fails changes nothing", (t) => {
  const path = join(createDataDirectory(t, { agents: {} }), "conflict.sqlite");
  const conflicting = new DatabaseSync(path);
  conflicting.exec("CREATE TABLE approvals (id INTEGER)");
  conflicting.close();
  assert.throws(() => openDatabase(path), /already exists/);
  assert.equal(versionOf(path), 0);
  const database = new DatabaseSync(path);
  assert.deepEqual(
    database
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all()
      .map(({ name }) => name),
    ["approvals"],
  );
  database.close();
});
