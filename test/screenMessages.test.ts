import assert from "node:assert/strict";
import { test } from "node:test";
import { readContext, readLink, readTask } from "../src/client/plugins/screen/readParams.ts";

const message = (text: unknown, role = "user") => ({ role, content: { type: "text", text } });

test("a page can only ask to open web addresses, shown as they really are", () => {
  assert.equal(readLink({ url: "https://example.com/a?b=1" }), "https://example.com/a?b=1");
  assert.equal(readLink({ url: "https://ex\u0430mple.com" }), "https://xn--exmple-4nf.com/");
  for (const url of [
    "javascript:alert(1)",
    "data:text/html,x",
    "file:///etc/passwd",
    "ritma",
    "",
    undefined,
    3,
    "https://bank.com@evil.com",
    `https://example.com/${"a".repeat(2_000)}`,
  ]) {
    assert.throws(() => readLink({ url }), /address/, String(url));
  }
});

test("a page can only suggest a readable task", () => {
  assert.equal(readTask(message("Fix issue 12\n\tsoon")), "Fix issue 12\n\tsoon");
  assert.equal(readTask(message("Fix\u200b it\u{e0041}\u202e")), "Fix it");
  for (const params of [
    message(" "),
    message(3),
    message("x".repeat(10_001)),
    message("hi", "assistant"),
    { role: "user", content: "hi" },
    {},
  ])
    assert.throws(() => readTask(params), /message/);
});

test("a page can only describe itself with a short, readable text", () => {
  const part = (text: unknown, type = "text") => ({ type, text });
  assert.equal(readContext({ content: [part("Sheet \u202e1"), part("cell B2")] }), "Sheet 1\ncell B2");
  assert.equal(readContext({ content: [] }), "");
  assert.equal(readContext({}), "");
  for (const content of ["hi", [part(3)], [part("x", "image")], [null], [part("x".repeat(2_001))]])
    assert.throws(() => readContext({ content }), /context/);
});
