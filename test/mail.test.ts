import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import type { AccountEntry, AccountSettings, Folder, Message, MessagePage } from "../plugins/mail/shared/protocol.ts";
import { until } from "./support/app.ts";
import { mailServer } from "./support/mailServer.ts";
import { pluginHarness, type PluginServer } from "./support/pluginServer.ts";

const { deliver, received, markSeen, connection } = mailServer();
const { start } = pluginHarness("mail");
const as = (agent: string) => ({ "ritma/agent": agent });
const LOCAL = {
  provider: "other",
  sender: "Ada",
  user: "",
  imap: { host: "localhost", port: 993 },
  smtp: { host: "localhost", port: 465 },
  rules: [],
} as const;

type Event = { event: string; agents: string[] };
type Running = PluginServer & { events: Event[] };

function plain(subject: string, { from = "Bob <bob@example.com>", headers = "", text = "Hello" } = {}): string {
  return `From: ${from}\nTo: me@example.com\nSubject: ${subject}\nDate: Thu, 24 Dec 2026 10:00:00 +0100\nMessage-ID: <${encodeURIComponent(subject)}@example.com>\n${headers}\n${text}\n`;
}

async function open(t: TestContext, volume?: string): Promise<Running> {
  const events: Event[] = [];
  const plugin = await start(t, {
    ...connection,
    ...(volume ? { volume } : {}),
    onEvent: (event) => events.push(event as Event),
  });
  return { ...plugin, events };
}

const save = ({ screen }: PluginServer, address: string, settings: Partial<AccountSettings>, password = "secret") =>
  screen<AccountEntry>("screen_save_account", { settings: { ...LOCAL, address, agents: [], ...settings }, password });

const idIn = (list: string, subject: string) =>
  list
    .split("\n- ")
    .find((entry) => entry.includes(subject))!
    .match(/id: (.+)/)![1]!;

async function newMessage(plugin: PluginServer, agent: string, subject: string): Promise<string> {
  const list = await until(`${subject} is listed`, async () => {
    const text = await plugin.text("list_new_messages", {}, as(agent));
    return text.includes(subject) ? text : undefined;
  });
  return idIn(list, subject);
}

test("a mailbox is saved only when its sign-in works, and the password never comes back", async (t) => {
  const plugin = await open(t);
  const wrong = { settings: { ...LOCAL, address: "setup@example.com", agents: [] }, password: "wrong" };
  assert.match(
    await plugin.failure("screen_save_account", wrong),
    /localhost refused the sign-in for setup@example\.com/,
  );
  assert.match(await plugin.failure("screen_save_account", { ...wrong, password: "" }), /Enter the password/);
  assert.match(
    await plugin.failure("screen_save_account", {
      settings: { ...wrong.settings, imap: { host: "imap.elsewhere.example", port: 993 } },
      password: "secret",
    }),
    /cannot be reached\. Add it with its port to hosts/,
  );
  assert.deepEqual(await plugin.screen("screen_accounts", {}), { accounts: [] });

  const { id } = await save(plugin, "setup@example.com", {});
  assert.match(
    await plugin.failure("screen_save_account", {
      settings: { ...LOCAL, address: "SETUP@example.com", agents: [] },
      password: "secret",
    }),
    /already set up/,
  );
  await save(plugin, "setup@example.com", { id, sender: "New name" }, "");
  const { accounts } = await plugin.screen<{ accounts: AccountEntry[] }>("screen_accounts", {});
  assert.deepEqual(
    accounts.map(({ sender, problem }) => [sender, problem]),
    [["New name", null]],
  );
  assert.doesNotMatch(JSON.stringify(accounts), /secret/);
  const { folders } = await plugin.screen<{ folders: Folder[] }>("screen_folders", { account: id });
  assert.deepEqual(
    folders.map(({ role }) => role),
    ["inbox", "drafts", "sent", "archive", "trash"],
  );
});

test("an agent uses only the mailboxes chosen for it", async (t) => {
  const plugin = await open(t);
  deliver("one@example.com", plain("For Alice"));
  await save(plugin, "one@example.com", { agents: ["alice"] });
  await save(plugin, "two@example.com", { agents: ["bob"] });
  const id = idIn(await plugin.text("list_messages", { mailbox: "one@example.com" }, as("alice")), "For Alice");
  assert.match(await plugin.text("read_message", { message: id }, as("alice")), /Hello/);
  assert.match(await plugin.text("list_mailboxes", {}, as("bob")), /^- two@example\.com\n/);
  assert.match(await plugin.text("list_mailboxes", {}, as("carol")), /cannot use any mailbox yet/);

  const refused = /You cannot use the mailbox/;
  assert.match(await plugin.failure("list_messages", { mailbox: "one@example.com" }, as("bob")), refused);
  assert.match(
    await plugin.failure(
      "send_message",
      { mailbox: "one@example.com", to: ["x@example.com"], subject: "x", text: "x" },
      as("bob"),
    ),
    refused,
  );
  for (const [name, input] of [
    ["read_message", {}],
    ["save_attachment", { attachment: "1" }],
    ["mark_handled", {}],
    ["assign_message", { agent: "bob" }],
  ] as const) {
    assert.match(await plugin.failure(name, { message: id, ...input }, as("bob")), refused, name);
  }
  assert.match(await plugin.failure("list_mailboxes", {}), /Only agents can use this tool/);
  const { tools } = await plugin.client.listTools();
  for (const { name, _meta } of tools)
    assert.deepEqual(
      (_meta!.ui as { visibility: string[] }).visibility,
      [name.startsWith("screen_") ? "app" : "model"],
      name,
    );
});

test("messages are read whatever their format", async (t) => {
  const plugin = await open(t);
  const address = "formats@example.com";
  deliver(
    address,
    plain("=?ISO-8859-1?Q?Caf=E9_r=E9serv=E9?=", {
      headers: "Content-Type: text/plain; charset=iso-8859-1\nContent-Transfer-Encoding: quoted-printable\n",
      text: "Table pour 4 =E0 20h, c'est not=\n=E9.",
    }),
  );
  deliver(
    address,
    plain("Only HTML", {
      headers: "Content-Type: text/html; charset=utf-8\nList-Id: <news.example.com>\n",
      text: '<style>p{color:red}</style><h1>Sale</h1><p>See <a href="https://example.com/sale">our offer</a></p><img src="https://example.com/track.png">',
    }),
  );
  const parts = [
    "--outer\nContent-Type: multipart/alternative; boundary=inner\n\n--inner\nContent-Type: text/plain\n\nThe plain version\n--inner\nContent-Type: text/html\n\n<p>The HTML version</p>\n--inner--",
    '--outer\nContent-Type: application/pdf\nContent-Disposition: attachment; filename="=?utf-8?Q?r=C3=A9sum=C3=A9.pdf?="\nContent-Transfer-Encoding: base64\n\nSGVsbG8gUERG',
    "--outer\nContent-Type: text/plain; charset=iso-8859-1\nContent-Disposition: attachment; filename=notes.txt\nContent-Transfer-Encoding: base64\n\n6Q==\n--outer--",
  ];
  deliver(
    address,
    plain("With files", { headers: "Content-Type: multipart/mixed; boundary=outer\n", text: parts.join("\n") }),
  );
  await save(plugin, address, { agents: ["alice"] });
  const list = await plugin.text("list_messages", { mailbox: address }, as("alice"));
  const read = (subject: string) => plugin.text("read_message", { message: idIn(list, subject) }, as("alice"));

  assert.match(await read("Café réservé"), /\n\nTable pour 4 à 20h, c'est noté\.$/);
  const html = await read("Only HTML");
  assert.match(html, /sent automatically or to a list/);
  assert.match(html, /\n\nSale\n+See our offer \[https:\/\/example\.com\/sale\]$/);
  assert.match(
    await read("With files"),
    /Attachments:\n- 2: résumé\.pdf \(application\/pdf, about 1 KB\)\n- 3: notes\.txt \(text\/plain, about 1 KB\)\n\nThe plain version$/,
  );
  assert.match(list, /With files\n.*with attachments/);

  const saved = await plugin.call(
    "save_attachment",
    { message: idIn(list, "With files"), attachment: "2" },
    as("alice"),
  );
  assert.deepEqual(
    [
      decodeURIComponent(saved.content[1]!.resource!.uri),
      Buffer.from(saved.content[1]!.resource!.blob, "base64").toString(),
    ],
    ["mail:///résumé.pdf", "Hello PDF"],
  );
  const text = await plugin.call(
    "save_attachment",
    { message: idIn(list, "With files"), attachment: "3" },
    as("alice"),
  );
  assert.equal(text.content[1]!.resource!.blob, "6Q==");
  assert.match(
    await plugin.failure("save_attachment", { message: idIn(list, "With files"), attachment: "9" }, as("alice")),
    /no such attachment/,
  );
  assert.match(
    await plugin.text("list_messages", { mailbox: address, unread_only: true }, as("alice")),
    /3 messages in total/,
  );
});

test("new mail wakes the right agent once, and again after a restart until it is handled", async (t) => {
  const plugin = await open(t);
  const address = "watched@example.com";
  deliver(address, plain("Old message"));
  await save(plugin, address, {
    agents: ["router", "billing"],
    rules: [{ field: "subject", text: "invoice", agent: "billing" }],
  });
  assert.match(await plugin.text("list_new_messages", {}, as("router")), /no new messages/);
  await until("the inbox is watched", async () =>
    (await plugin.inVolume("cat", "/data/tasks.json")).includes("lastUid"),
  );

  deliver(address, plain("A question"));
  const question = await newMessage(plugin, "router", "A question");
  deliver(address, plain("Your INVOICE 7"));
  const invoice = await newMessage(plugin, "billing", "INVOICE 7");
  deliver(address, plain("Note to myself", { from: address }));
  deliver(address, plain("Another question"));
  await newMessage(plugin, "router", "Another question");
  assert.deepEqual(plugin.events, [
    { event: "received", agents: ["router", "billing"] },
    { event: "assigned", agents: ["billing"] },
    { event: "received", agents: ["router", "billing"] },
  ]);
  const forRouter = await plugin.text("list_new_messages", {}, as("router"));
  for (const subject of [/INVOICE/, /Old message/, /Note to myself/]) assert.doesNotMatch(forRouter, subject);

  assert.match(await plugin.failure("mark_handled", { message: invoice }, as("router")), /assigned to billing/);
  assert.match(
    await plugin.failure("assign_message", { message: question, agent: "stranger" }, as("router")),
    /stranger cannot use this mailbox/,
  );
  await plugin.text("assign_message", { message: question, agent: "billing" }, as("router"));
  assert.deepEqual(plugin.events.at(-1), { event: "assigned", agents: ["billing"] });
  await plugin.text("mark_handled", { message: invoice }, as("billing"));
  await plugin.close();

  const again = await open(t, plugin.volume);
  await until("it rings again", () => again.events.length === 2);
  assert.deepEqual(again.events, [
    { event: "assigned", agents: ["billing"] },
    { event: "received", agents: ["router", "billing"] },
  ]);
  assert.match(await again.text("list_new_messages", {}, as("billing")), /A question/);
});

test("mail that arrives while an agent looks at the list is not lost", async (t) => {
  const plugin = await open(t);
  const address = "busy@example.com";
  await save(plugin, address, { agents: ["router"] });
  await until("the inbox is watched", async () =>
    (await plugin.inVolume("cat", "/data/tasks.json")).includes("lastUid"),
  );
  for (let round = 1; round <= 12; round += 1) {
    deliver(address, plain(`First of ${round}`));
    deliver(address, plain(`Second of ${round}`));
    for (const subject of [`First of ${round}`, `Second of ${round}`])
      await plugin.text("mark_handled", { message: await newMessage(plugin, "router", subject) }, as("router"));
  }
});

test("two agents cannot pass a message back and forth for ever", async (t) => {
  const plugin = await open(t);
  deliver("loop@example.com", plain("Hot potato"));
  await save(plugin, "loop@example.com", { agents: ["alice", "bob"] });
  const message = idIn(await plugin.text("list_messages", { mailbox: "loop@example.com" }, as("alice")), "Hot potato");
  for (const agent of ["bob", "alice", "bob", "alice", "bob"])
    await plugin.text("assign_message", { message, agent }, as("alice"));
  assert.match(await plugin.failure("assign_message", { message, agent: "alice" }, as("bob")), /passed on too often/);
});

test("a message is sent once, as written, with a copy and its thread", async (t) => {
  const plugin = await open(t);
  const address = "sender@example.com";
  deliver(address, plain("Lunch?", { headers: "References: <first@example.com>\nList-Id: <not.a.reference>\n" }));
  await save(plugin, address, { agents: ["alice"] });
  const question = idIn(await plugin.text("list_messages", { mailbox: address }, as("alice")), "Lunch?");
  const attachment = { name: "menu.txt", data: Buffer.from("Soup").toString("base64") };
  const sent = await plugin.text(
    "send_message",
    {
      mailbox: address,
      to: ["Bob <guest@example.com>"],
      bcc: ["hidden@example.com"],
      subject: "Re: Lunch?\r\nX-Injected: yes",
      text: "Yes, à midi",
      reply_to: question,
      attachment,
    },
    as("alice"),
  );
  assert.equal(sent, "Sent to guest@example.com, hidden@example.com.");
  const mail = received("guest@example.com");
  assert.match(mail, /^From: Ada <sender@example\.com>$/m);
  assert.match(mail, /^In-Reply-To: <Lunch%3F@example\.com>$/m);
  assert.match(mail, /^References: <first@example\.com>\s+<Lunch%3F@example\.com>$/m);
  assert.doesNotMatch(mail, /^X-Injected/m);
  assert.doesNotMatch(mail, /hidden@example\.com|not\.a\.reference/);
  assert.match(mail, /filename=menu\.txt/);
  assert.match(received("hidden@example.com"), /menu\.txt/);
  assert.match(
    await plugin.text("list_messages", { mailbox: address, folder: "Sent Messages" }, as("alice")),
    /1 message in total\.\n- Re: Lunch\?/,
  );

  const failing = (to: string[]) =>
    plugin.failure("send_message", { mailbox: address, to, subject: "x", text: "x" }, as("alice"));
  assert.match(await failing(["not an address"]), /is not one e-mail address/);
  assert.match(await failing(["a@example.com, b@example.com"]), /is not one e-mail address/);
  assert.match(await failing(["refused@example.com"]), /No such user/);
});

test("the page searches, turns pages, marks, archives and removes", async (t) => {
  const plugin = await open(t);
  const address = "page@example.com";
  for (let number = 1; number <= 52; number += 1)
    deliver(address, plain(`Message ${String(number).padStart(2, "0")}`, { text: number === 7 ? "a needle" : "hay" }));
  const { id: account } = await save(plugin, address, { agents: ["alice"] });
  const list = (more: object = {}) =>
    plugin.screen<MessagePage>("screen_messages", { account, folder: "INBOX", ...more });
  const first = await list();
  assert.deepEqual([first.total, first.messages.length], [52, 50]);
  const second = await list({ before: first.next });
  assert.deepEqual([second.messages.length, second.next], [2, null]);
  const [found] = (await list({ search: "needle" })).messages;
  assert.equal(found!.subject, "Message 07");

  assert.equal((await plugin.screen<Message>("screen_message", { id: found!.id })).text, "a needle");
  assert.equal((await list({ search: "needle" })).messages[0]!.isUnread, true);
  await plugin.screen("screen_mark", { id: found!.id, isUnread: false });
  assert.equal((await list({ search: "needle" })).messages[0]!.isUnread, false);
  await plugin.screen("screen_archive", { id: found!.id });
  assert.equal((await list({ search: "needle" })).messages.length, 0);
  assert.equal((await list({ folder: "Archive" })).messages[0]!.subject, "Message 07");
  assert.match(await plugin.failure("screen_message", { id: found!.id }), /no longer in this folder/);
  assert.match(
    await plugin.failure("screen_message", { id: found!.id.replace(/\/\d+\//, "/1/") }),
    /renumbered this folder/,
  );

  await plugin.screen("screen_remove_account", { id: account });
  assert.deepEqual(await plugin.screen("screen_accounts", {}), { accounts: [] });
  assert.match(await plugin.failure("screen_messages", { account, folder: "INBOX" }), /was removed/);
});

test("the page gets what it saw last at once, and every reload shows what changed elsewhere", async (t) => {
  const plugin = await open(t);
  const address = "again@example.com";
  deliver(address, plain("First"));
  const { id: account } = await save(plugin, address, { agents: ["alice"] });
  const place = { account, folder: "INBOX" };
  const recall = async <Data>(name: string, input: object) =>
    (await plugin.screen<{ remembered: Data | null }>(name, { ...input, onlyRemembered: true })).remembered;
  const load = () => plugin.screen<MessagePage>("screen_messages", place);
  assert.equal(await recall("screen_messages", place), null);
  assert.equal(await recall("screen_folders", { account }), null);

  const page = await load();
  assert.deepEqual(await recall("screen_messages", place), page);
  const { folders } = await plugin.screen<{ folders: Folder[] }>("screen_folders", { account });
  assert.deepEqual(await recall("screen_folders", { account }), folders);
  const { id } = page.messages[0]!;
  assert.equal(await recall("screen_message", { id }), null);
  const message = await plugin.screen<Message>("screen_message", { id });
  assert.equal(message.isUnread, true);
  assert.deepEqual(await recall("screen_message", { id }), message);

  markSeen(address, "First");
  deliver(address, plain("Second"));
  const subjects = async () => (await load()).messages.map(({ subject, isUnread }) => [subject, isUnread]);
  assert.deepEqual(await subjects(), [
    ["Second", true],
    ["First", false],
  ]);
  assert.deepEqual(await plugin.screen<Message>("screen_message", { id }), { ...message, isUnread: false });
  await plugin.text("assign_message", { message: id, agent: "alice" }, as("alice"));
  assert.deepEqual((await recall<Message>("screen_message", { id }))!.task, { agent: "alice" });

  await plugin.screen("screen_archive", { id });
  assert.match(await plugin.failure("screen_message", { id }), /no longer in this folder/);
  await plugin.screen("screen_remove_account", { id: account });
  assert.match(await plugin.failure("screen_message", { id, onlyRemembered: true }), /was removed/);
});
