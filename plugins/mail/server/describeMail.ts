import type { AccountEntry, Folder, Message, Person, Task } from "../shared/protocol.ts";
import { MAX_CHARACTERS_FOR_AGENTS } from "../shared/limits.ts";
import type { Listed } from "./messages.ts";

const INVISIBLE = /(?![\n\t])[\p{Cc}\p{Cf}]/gu;
const oneLine = (text: string) => text.replace(/\s+/g, " ").replace(INVISIBLE, "").trim();
const describePerson = ({ name, address }: Person) =>
  name ? `${oneLine(name)} <${oneLine(address)}>` : oneLine(address);
const describePeople = (people: Person[]) => people.map(describePerson).join(", ") || "nobody";
const describeTime = (date: string) => `${date.slice(0, 16).replace("T", " ")} UTC`;
const describeTask = (task: Task | null) =>
  task ? [task.agent ? `new, assigned to ${task.agent}` : "new, not handled"] : [];

export function describeEntry(
  { id, from, subject, date, isUnread, hasAttachments }: Listed,
  task: Task | null,
): string {
  const marks = [
    ...(isUnread ? ["unread"] : []),
    ...(hasAttachments ? ["with attachments"] : []),
    ...describeTask(task),
  ];
  return `- ${oneLine(subject) || "(no subject)"}\n  from ${describePeople(from)}, ${describeTime(date)}${marks.length > 0 ? `, ${marks.join(", ")}` : ""}\n  id: ${id}`;
}

export function describeMailbox({ address, agents, problem }: AccountEntry, folders: Folder[]): string {
  const list = folders.map(
    ({ path, role, unread }) =>
      `  - ${path}${role && role !== "inbox" ? ` (${role})` : ""}${unread > 0 ? `, ${unread} unread` : ""}`,
  );
  return [
    `- ${address}${problem ? `, not connected: ${problem}` : ""}`,
    `  Agents that can use it: ${agents.join(", ")}`,
    "  Folders:",
    ...list,
  ].join("\n");
}

export function describeMessage(message: Omit<Message, "task">, start: number): string {
  const { from, to, cc, replyTo, subject, date, attachments, isAutomatic, isCut } = message;
  const text = message.text.replace(INVISIBLE, "");
  const end = start + MAX_CHARACTERS_FOR_AGENTS;
  return [
    `Subject: ${oneLine(subject) || "(none)"}`,
    `From: ${describePeople(from)}`,
    `To: ${describePeople(to)}`,
    ...(cc.length > 0 ? [`Cc: ${describePeople(cc)}`] : []),
    `Answers go to: ${describePeople(replyTo)}`,
    `Date: ${describeTime(date)}`,
    ...(isAutomatic
      ? ["This message was sent automatically or to a list. Do not answer it unless the user asked for that."]
      : []),
    ...(attachments.length > 0
      ? [
          "Attachments:",
          ...attachments.map(
            ({ part, name, type, size }) => `- ${part}: ${oneLine(name)} (${type}, about ${Math.ceil(size / 1024)} KB)`,
          ),
        ]
      : []),
    "",
    text.slice(start, end) || "(no text)",
    ...(text.length > end
      ? [`\nThere is more. Read on with start ${end}.`]
      : isCut
        ? ["\nThe rest is too long to show."]
        : []),
  ].join("\n");
}
