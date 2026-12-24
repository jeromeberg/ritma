import type { Message } from "../shared/protocol.ts";
import { folderName } from "./folderName.ts";
import type { Place } from "./api.ts";
import { fullName } from "./people.ts";

const MAX_PART = 300;
const cut = (text: string) => (text.length > MAX_PART ? `${text.slice(0, MAX_PART)}…` : text);

export const nameOfPlace = ({ folder }: Place) =>
  folderName({ role: folder === "INBOX" ? "inbox" : null, name: folder });
export const describePlace = (address: string, { folder }: Place) =>
  `Mailbox ${address}, folder "${folder}", no e-mail open`;

export function describeMessage(address: string, id: string, message: Message | undefined): string {
  const about = message
    ? ` "${cut(message.subject || "No subject")}" from ${cut(message.from.map(fullName).join(", ") || "unknown")}`
    : "";
  return `E-mail${about}, in the mailbox ${address} (message id ${id})`;
}
