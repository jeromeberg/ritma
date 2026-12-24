import assert from "node:assert/strict";
import { test } from "node:test";
import { changedFields, mergeEdits } from "../src/client/mergeEdits.ts";

test("saving a form keeps what changed elsewhere since it was opened", () => {
  const opened = { permissions: { shell: "ask", web: "allow" }, budget: { month: 30, thread: 2 }, name: "Coder" };
  const edited = { permissions: { shell: "allow" }, budget: { month: 30, thread: 3 }, name: "Coder" };
  const latest = {
    permissions: { shell: "ask", web: "allow", browser: "deny" },
    budget: { month: 5, thread: 2 },
    name: "Builder",
  };
  const merged = mergeEdits<object>(opened, edited, latest);
  assert.deepEqual(merged, {
    permissions: { shell: "allow", browser: "deny" },
    budget: { month: 5, thread: 3 },
    name: "Builder",
  });
  assert.deepEqual(Object.keys(changedFields(latest, merged)), ["permissions", "budget"]);
});
