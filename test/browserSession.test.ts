import assert from "node:assert/strict";
import { test } from "node:test";
import { createBrowserSession } from "../src/server/browser/session.ts";

test("two viewers at the same time start one browser", async () => {
  let starts = 0;
  const session = createBrowserSession({
    async startContainer() {
      starts++;
      await new Promise((resolve) => setTimeout(resolve, 10));
      throw new Error("no container here");
    },
    stopContainer: async () => undefined,
    isAlive: async () => false,
    isBusy: async () => false,
    changed: () => undefined,
  });
  const handlers = { onFrame: () => undefined, onUrl: () => undefined, onClose: () => undefined };
  const results = await Promise.allSettled([session.watch(handlers), session.watch(handlers)]);
  assert.deepEqual(
    results.map(({ status }) => status),
    ["rejected", "rejected"],
  );
  assert.equal(starts, 1);
  await assert.rejects(session.watch(handlers), /no container/);
  assert.equal(starts, 2);
  assert.equal(session.state().running, false);
});
