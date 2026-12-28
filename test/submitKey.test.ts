import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import type { KeyboardEvent } from "react";
import { isSubmitKey } from "../src/client/submitKey.ts";

const press = (keys: object = {}) =>
  isSubmitKey({
    key: "Enter",
    shiftKey: false,
    metaKey: false,
    ctrlKey: false,
    nativeEvent: { isComposing: false },
    ...keys,
  } as KeyboardEvent);

function useScreen(t: TestContext, isTouch: boolean) {
  const target = globalThis as { matchMedia?: unknown };
  target.matchMedia = () => ({ matches: isTouch });
  t.after(() => delete target.matchMedia);
}

test("Return sends with a mouse and starts a new line on a touch screen", (t) => {
  useScreen(t, false);
  assert.deepEqual([press(), press({ shiftKey: true }), press({ key: "a" })], [true, false, false]);
  useScreen(t, true);
  assert.deepEqual([press(), press({ metaKey: true }), press({ ctrlKey: true })], [false, true, true]);
  assert.equal(press({ metaKey: true, nativeEvent: { isComposing: true } }), false);
});
