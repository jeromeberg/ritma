import assert from "node:assert/strict";
import { test } from "node:test";
import { createControl } from "../src/server/live/control.ts";
import { latestOnly } from "../src/server/live/latestOnly.ts";

test("a slow viewer gets the latest picture, not all of them", () => {
  const seen: number[] = [];
  let shown = () => {};
  const add = latestOnly<number>((item, done) => {
    seen.push(item);
    shown = done;
  });
  for (const item of [1, 2, 3, 4]) add(item);
  shown();
  shown();
  add(5);
  assert.deepEqual(seen, [1, 4, 5]);
});

test("control returned while it is still being taken is really returned", async () => {
  const control = createControl({ isBusy: async () => false, changed: () => undefined }, "desktop");
  const steps: string[] = [];
  const taken = control.take(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
    steps.push("opened");
  });
  await control.giveBack(async () => void steps.push("closed"));
  await taken;
  assert.deepEqual([steps, control.current()], [["opened", "closed"], "agent"]);
});
