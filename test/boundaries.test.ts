import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { test } from "node:test";

test("only the runtime module imports Pi", () => {
  const files = globSync("src/**/*.{ts,tsx}").filter((path) => !path.startsWith("src/server/runtime/"));
  const importing = files.filter((path) => readFileSync(path, "utf8").includes("@earendil-works/"));
  assert.deepEqual(importing, []);
});
