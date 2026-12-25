import assert from "node:assert/strict";
import { test } from "node:test";
import type { FetchQueryObject, ImapFlow } from "imapflow";
import { openCaldavStore } from "../plugins/calendar/server/stores/caldavStore.ts";
import { openConnection } from "../plugins/calendar/server/stores/caldavAccount.ts";
import { createMemory } from "../plugins/common/server/memory.ts";
import type { Mailbox } from "../plugins/mail/server/mailbox.ts";
import { listMessages } from "../plugins/mail/server/messages.ts";
import { createRemembered } from "../plugins/mail/server/remembered.ts";

test("a memory keeps what was used last and drops the rest", () => {
  const memory = createMemory<number>(2);
  memory.set("a", 1);
  memory.set("b", 2);
  assert.equal(memory.get("a"), 1);
  memory.set("c", 3);
  assert.deepEqual([memory.get("a"), memory.get("b"), memory.get("c")], [1, undefined, 3]);
});

test("a list of messages asks only for the flags of those it knows, and shows them in order", async () => {
  const seen = new Set<number>();
  let uids = [1, 2];
  const asked: { uids: number[]; isWhole: boolean }[] = [];
  const client = {
    search: async () => uids,
    fetchAll: async (wanted: number[], query: FetchQueryObject) => {
      asked.push({ uids: wanted, isWhole: query.envelope === true });
      return wanted.map((uid) => ({
        uid,
        flags: new Set(seen.has(uid) ? ["\\Seen"] : []),
        ...(query.envelope ? { envelope: { subject: `Message ${uid}` } } : {}),
      }));
    },
  } as unknown as ImapFlow;
  let uidValidity = "7";
  const mailbox = {
    account: { id: "a1b2c3d4" },
    remembered: createRemembered(),
    inFolder: (_: string, work: (client: ImapFlow, uidValidity: string) => unknown) => work(client, uidValidity),
  } as unknown as Mailbox;
  const list = async () => {
    asked.length = 0;
    const { messages } = await listMessages(mailbox, { folder: "INBOX", count: 50 });
    return messages.map(({ subject, isUnread }) => `${subject}${isUnread ? "" : ", read"}`);
  };
  assert.deepEqual(await list(), ["Message 2", "Message 1"]);
  uids = [1, 2, 3];
  seen.add(2);
  assert.deepEqual(await list(), ["Message 3", "Message 2, read", "Message 1"]);
  assert.deepEqual(asked, [
    { uids: [3], isWhole: true },
    { uids: [2, 1], isWhole: false },
  ]);
  uidValidity = "8";
  await list();
  assert.deepEqual(asked, [{ uids: [3, 2, 1], isWhole: true }]);
});

test("a calendar downloads only the events that changed", async () => {
  const files = new Map([
    ["/cal/one.ics", { etag: "1", data: "first" }],
    ["/cal/two.ics", { etag: "1", data: "second" }],
  ]);
  const downloads: string[] = [];
  const answer: typeof fetch = async (_input, init) => {
    const body = String(init?.body);
    const wanted = [...files].filter(([path]) => !body.includes("multiget") || body.includes(path));
    if (body.includes("multiget")) downloads.push(...wanted.map(([path]) => path));
    const responses = wanted.map(
      ([path, { etag, data }]) =>
        `<response><href>${path}</href><propstat><prop><getetag>"${etag}"</getetag>${body.includes("multiget") ? `<C:calendar-data>${data}</C:calendar-data>` : ""}</prop><status>HTTP/1.1 200 OK</status></propstat></response>`,
    );
    return new Response(
      `<?xml version="1.0"?><multistatus xmlns="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">${responses.join("")}</multistatus>`,
      { status: 207, headers: { "content-type": "application/xml" } },
    );
  };
  const connection = openConnection({
    id: "a",
    kind: "caldav",
    user: "u",
    server: "https://example.com",
    password: "p",
  });
  const store = openCaldavStore(
    { ...connection, options: { ...connection.options, fetch: answer } },
    "https://example.com/cal/",
  );
  const list = async () => {
    downloads.length = 0;
    const found = await store.list({ from: "2026-03-01", to: "2026-04-01" });
    return found.map(({ data }) => data).sort();
  };
  assert.deepEqual(await list(), ["first", "second"]);
  assert.equal(downloads.length, 2);
  assert.deepEqual(await list(), ["first", "second"]);
  assert.deepEqual(downloads, []);
  files.set("/cal/two.ics", { etag: "2", data: "changed" });
  assert.deepEqual(await list(), ["changed", "first"]);
  assert.deepEqual(downloads, ["/cal/two.ics"]);
  files.delete("/cal/one.ics");
  assert.deepEqual(await list(), ["changed"]);
});
