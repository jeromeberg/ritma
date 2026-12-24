import assert from "node:assert/strict";
import { test } from "node:test";
import { type Contact, matchingContacts, parseMention } from "../src/client/mentions.ts";

const coder: Contact = { id: "coder", name: "Coder", description: "Writes code", chatId: "chat-1" };
const surfer: Contact = { id: "web", name: "Surfer", description: "Browses", chatId: "chat-2" };
const contacts = [coder, surfer];

test("typing @ lists the agents, filtered by id or name", () => {
  assert.deepEqual(matchingContacts("@", contacts), contacts);
  assert.deepEqual(matchingContacts("@CO", contacts), [coder]);
  assert.deepEqual(matchingContacts("@we", contacts), [surfer]);
  assert.deepEqual(matchingContacts("@surf", contacts), [surfer]);
  assert.deepEqual(matchingContacts("@nobody", contacts), []);
});

test("the list closes once the message begins", () => {
  assert.deepEqual(matchingContacts("@coder ", contacts), []);
  assert.deepEqual(matchingContacts("", contacts), []);
});

test("a mention carries the whole message, also over several lines", () => {
  assert.deepEqual(parseMention("@coder fix the build", contacts), {
    id: "coder",
    message: "fix the build",
    contact: coder,
  });
  assert.deepEqual(parseMention("@Coder\nfirst\n\nsecond @web", contacts), {
    id: "coder",
    message: "first\n\nsecond @web",
    contact: coder,
  });
});

test("a mention without a message or of an unknown agent is recognised as such", () => {
  assert.deepEqual(parseMention("@coder ", contacts), { id: "coder", message: "", contact: coder });
  assert.deepEqual(parseMention("@nobody hello", contacts), { id: "nobody", message: "hello", contact: undefined });
});

test("an @ anywhere but at the start is ordinary text", () => {
  for (const text of ["ask @coder", " @coder hello", "me@example.com", "@ hello"]) {
    assert.equal(parseMention(text, contacts), undefined);
    assert.deepEqual(matchingContacts(text, contacts), []);
  }
});
