import { buffer } from "node:stream/consumers";
import type {
  FetchMessageObject,
  FetchQueryObject,
  ImapFlow,
  MessageAddressObject,
  MessageStructureObject,
  SearchObject,
} from "imapflow";
import { MAX_FILE_BYTES, MAX_TEXT_BYTES, MAX_TEXT_CHARACTERS } from "../shared/limits.ts";
import type { Message, MessageEntry, MessagePage, Person } from "../shared/protocol.ts";
import { folderFor } from "./folders.ts";
import { htmlToText } from "./htmlToText.ts";
import type { Mailbox } from "./mailbox.ts";
import { type MessageRef, parseMessageId, writeMessageId } from "./messageId.ts";
import { attachmentsOf, htmlParts, textParts } from "./structure.ts";

export type Listed = Omit<MessageEntry, "task">;
export type ListedPage = Omit<MessagePage, "messages"> & { messages: Listed[] };
export type ReadMessage = Omit<Message, "task">;
export type Filter = { search?: string; from?: string; since?: string; unreadOnly?: boolean };
type Page = { folder: string; before?: number; count: number } & Filter;
type Place = Omit<MessageRef, "uid">;

const FOR_LIST: FetchQueryObject = { uid: true, flags: true, envelope: true, bodyStructure: true, internalDate: true };
const FOR_FLAGS: FetchQueryObject = { uid: true, flags: true };
const FOR_READING: FetchQueryObject = {
  ...FOR_LIST,
  headers: ["references", "auto-submitted", "list-id", "precedence"],
};
const AUTOMATIC = /^(auto-submitted:\s*(?!no\b)\S|list-id:|precedence:\s*(bulk|list|junk|auto_reply))/im;
const REFERENCES = /^references:((?:.|\r?\n[ \t])*)/im;
const MESSAGE_ID = /<[^<>\s]+>/g;

const toPerson = ({ name, address }: MessageAddressObject): Person => ({ name: name ?? "", address: address ?? "" });
const people = (list: MessageAddressObject[] | undefined) => (list ?? []).map(toPerson);

const isUnread = ({ flags }: FetchMessageObject) => !flags?.has("\\Seen");

function toEntry(message: FetchMessageObject, place: Place): Listed {
  const { uid, envelope, bodyStructure, internalDate } = message;
  return {
    id: writeMessageId({ ...place, uid }),
    from: people(envelope?.from),
    to: people(envelope?.to),
    subject: envelope?.subject ?? "",
    date: new Date(internalDate ?? envelope?.date ?? 0).toISOString(),
    isUnread: isUnread(message),
    hasAttachments: bodyStructure ? attachmentsOf(bodyStructure).length > 0 : false,
  };
}

function toSearch({ search, from, since, unreadOnly }: Filter): SearchObject {
  const query: SearchObject = {
    ...(search ? { text: search } : {}),
    ...(from ? { from } : {}),
    ...(since ? { since: new Date(since) } : {}),
    ...(unreadOnly ? { seen: false } : {}),
  };
  return Object.keys(query).length > 0 ? query : { all: true };
}

export async function entriesOf(client: ImapFlow, place: Place, uids: number[]): Promise<Listed[]> {
  if (uids.length === 0) return [];
  const found = await client.fetchAll(uids, FOR_LIST, { uid: true });
  return found.sort((one, other) => other.uid - one.uid).map((message) => toEntry(message, place));
}

async function rememberedEntriesOf(
  { remembered: { entries } }: Mailbox,
  client: ImapFlow,
  place: Place,
  uids: number[],
): Promise<Listed[]> {
  const known = new Map(uids.map((uid) => [uid, entries.get(writeMessageId({ ...place, uid }))]));
  const knownUids = uids.filter((uid) => known.get(uid));
  const added = await entriesOf(
    client,
    place,
    uids.filter((uid) => !known.get(uid)),
  );
  const flagged = knownUids.length > 0 ? await client.fetchAll(knownUids, FOR_FLAGS, { uid: true }) : [];
  const updated = flagged.map((message) => ({ ...known.get(message.uid)!, isUnread: isUnread(message) }));
  const found = new Map([...added, ...updated].map((entry) => [entry.id, entries.set(entry.id, entry)]));
  return uids.flatMap((uid) => found.get(writeMessageId({ ...place, uid })) ?? []);
}

export function listMessages(
  mailbox: Mailbox,
  { folder, before = Infinity, count, ...filter }: Page,
): Promise<ListedPage> {
  return mailbox.inFolder(folder, async (client, uidValidity) => {
    const all = (await client.search(toSearch(filter), { uid: true })) || [];
    const older = all.filter((uid) => uid < before).sort((one, other) => other - one);
    const shown = older.slice(0, count);
    const messages = await rememberedEntriesOf(
      mailbox,
      client,
      { account: mailbox.account.id, uidValidity, folder },
      shown,
    );
    return { messages, total: all.length, next: older.length > count ? shown.at(-1)! : null };
  });
}

function inMessage<Result>(
  mailbox: Mailbox,
  { folder, uidValidity, uid }: MessageRef,
  work: (client: ImapFlow, uid: string) => Promise<Result>,
): Promise<Result> {
  return mailbox.inFolder(folder, async (client, current) => {
    if (current !== uidValidity) throw new Error("The mail server renumbered this folder. List its messages again.");
    return work(client, String(uid));
  });
}

async function fetchMessage(client: ImapFlow, uid: string, query: FetchQueryObject): Promise<FetchMessageObject> {
  const message = await client.fetchOne(uid, query, { uid: true });
  if (!message) throw new Error("This message is no longer in this folder. It was moved or deleted.");
  return message;
}

async function downloadText(client: ImapFlow, uid: string, part: string): Promise<string> {
  const { content } = await client.download(uid, part, { uid: true, maxBytes: MAX_TEXT_BYTES });
  return content ? (await buffer(content)).toString("utf8") : "";
}

async function joinParts(client: ImapFlow, uid: string, parts: ReturnType<typeof textParts>): Promise<string> {
  const texts: string[] = [];
  for (const { part, isHtml } of parts) {
    const text = await downloadText(client, uid, part);
    texts.push(isHtml ? htmlToText(text) : text);
  }
  return texts.join("\n\n").replaceAll("\r\n", "\n").trim();
}

async function textOf(client: ImapFlow, uid: string, structure: MessageStructureObject): Promise<string> {
  return (await joinParts(client, uid, textParts(structure))) || joinParts(client, uid, htmlParts(structure));
}

export function readMessage(mailbox: Mailbox, ref: MessageRef): Promise<ReadMessage> {
  const { messages } = mailbox.remembered;
  const id = writeMessageId(ref);
  return inMessage(mailbox, ref, async (client, uid) => {
    const known = messages.get(id);
    if (known) return messages.set(id, { ...known, isUnread: isUnread(await fetchMessage(client, uid, FOR_FLAGS)) });
    const message = await fetchMessage(client, uid, FOR_READING);
    const { envelope, bodyStructure } = message;
    const headers = message.headers?.toString("utf8") ?? "";
    const text = bodyStructure ? await textOf(client, uid, bodyStructure) : "";
    return messages.set(id, {
      ...toEntry(message, ref),
      cc: people(envelope?.cc),
      replyTo: people(envelope?.replyTo ?? envelope?.from),
      text: text.slice(0, MAX_TEXT_CHARACTERS),
      isCut: text.length > MAX_TEXT_CHARACTERS,
      attachments: bodyStructure ? attachmentsOf(bodyStructure) : [],
      messageId: envelope?.messageId ?? "",
      references: REFERENCES.exec(headers)?.[1]?.match(MESSAGE_ID) ?? [],
      isAutomatic: AUTOMATIC.test(headers),
    });
  });
}

export function downloadAttachment(
  mailbox: Mailbox,
  ref: MessageRef,
  part: string,
): Promise<{ name: string; type: string; data: Buffer }> {
  return inMessage(mailbox, ref, async (client, uid) => {
    const { bodyStructure } = await fetchMessage(client, uid, { bodyStructure: true });
    const attachment =
      bodyStructure && attachmentsOf(bodyStructure).find((each) => each.part === part || each.name === part);
    if (!attachment) throw new Error("This message has no such attachment.");
    const { content } = await client.download(uid, attachment.part, {
      uid: true,
      maxBytes: MAX_FILE_BYTES + 1,
      decodeText: false,
    });
    if (!content) throw new Error("The mail server did not send this attachment.");
    const data = await buffer(content);
    if (data.length > MAX_FILE_BYTES)
      throw new Error(
        `${attachment.name} is larger than ${MAX_FILE_BYTES / 1024 / 1024} MB, so it cannot be saved here.`,
      );
    return { name: attachment.name, type: attachment.type, data };
  });
}

export function markUnread(mailbox: Mailbox, ref: MessageRef, isUnread: boolean): Promise<void> {
  return inMessage(mailbox, ref, async (client, uid) => {
    if (isUnread) await client.messageFlagsRemove(uid, ["\\Seen"], { uid: true });
    else await client.messageFlagsAdd(uid, ["\\Seen"], { uid: true });
  });
}

export function archiveMessage(mailbox: Mailbox, ref: MessageRef): Promise<void> {
  return inMessage(mailbox, ref, async (client, uid) => {
    const target = await folderFor(client, "archive");
    if (!target) throw new Error("This mailbox has no archive folder.");
    if (!(await client.messageMove(uid, target, { uid: true })))
      throw new Error("The mail server did not move this message.");
  });
}

const missingIn = (ids: string[], found: Listed[]) => ids.filter((id) => !found.some((entry) => entry.id === id));

export async function entriesByIds(
  mailboxOf: (account: string) => Mailbox,
  ids: string[],
): Promise<{ found: Listed[]; missing: string[] }> {
  const refs = ids.map(parseMessageId);
  const places = Map.groupBy(refs, ({ account, folder, uidValidity }) =>
    JSON.stringify([account, folder, uidValidity]),
  );
  const lists = await Promise.all(
    [...places.values()].map(([first, ...others]) =>
      mailboxOf(first!.account).inFolder(first!.folder, async (client, uidValidity) =>
        uidValidity === first!.uidValidity
          ? entriesOf(
              client,
              first!,
              [first!, ...others].map(({ uid }) => uid),
            )
          : [],
      ),
    ),
  );
  const found = lists.flat();
  return { found, missing: missingIn(ids, found) };
}
