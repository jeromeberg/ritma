import assert from "node:assert/strict";
import { test } from "node:test";
import { createPrivacy } from "../src/server/browser/privacy.ts";

function press(privacy: ReturnType<typeof createPrivacy>, text: string) {
  for (const character of text) privacy.userPressed({ key: character, text: character });
}

test("typed text is hidden in every spelling, also after corrections", () => {
  const privacy = createPrivacy();
  press(privacy, "s3cret wordx");
  privacy.userPressed({ key: "Backspace" });
  privacy.userPressed({ key: "Tab" });
  press(privacy, "né&1");
  const output = privacy.redact(
    'https://x/?a=s3cret+word&b=s3cret%20word&c=n%C3%A9%261\n- textbox "A": s3cret word\n"né&1"',
  );
  assert.doesNotMatch(output, /s3cret|né|n%C3/);
});

test("holding shift does not split typed text", () => {
  const privacy = createPrivacy();
  press(privacy, "a");
  privacy.userPressed({ key: "Shift" });
  press(privacy, "B1");
  assert.equal(privacy.redact("code aB1"), "code [hidden: typed by the user]");
});

test("field values are hidden unless the agent typed them or the page had them before", () => {
  const privacy = createPrivacy();
  privacy.agentTyped("Alice");
  privacy.knownValues(["Paris"]);
  privacy.hideUnknownValues(["Alice", "Paris", "06 12 34", "7", "line one\nline two"]);
  const output = privacy.redact(
    '- textbox "Name" [ref=e1]: Alice\n- textbox "City": Paris\n- textbox "Phone": 06 12 34\n- textbox "Age" [ref=e7]: 7\n- StaticText "7"\n- textbox "Note": line one\nline two',
  );
  assert.match(output, /Alice[\s\S]*Paris/);
  assert.match(output, /ref=e7/);
  assert.doesNotMatch(output, /06 12|: 7$|"7"|line one|line two/m);
});
