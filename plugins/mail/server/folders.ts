import type { ImapFlow, ListResponse } from "imapflow";
import type { Folder, FolderRole } from "../shared/protocol.ts";

const ROLES: Record<string, FolderRole> = {
  "\\Inbox": "inbox",
  "\\Drafts": "drafts",
  "\\Sent": "sent",
  "\\Archive": "archive",
  "\\All": "archive",
  "\\Junk": "junk",
  "\\Trash": "trash",
};
const ORDER: (FolderRole | null)[] = ["inbox", "drafts", "sent", "archive", "junk", "trash", null];
const HOLDS_NO_MAIL = ["\\Noselect", "\\NonExistent"];

const roleOf = ({ specialUse }: ListResponse) => ROLES[specialUse ?? ""] ?? null;
const holdsMail = ({ flags }: ListResponse) => !HOLDS_NO_MAIL.some((flag) => flags.has(flag));

export async function listFolders(client: ImapFlow): Promise<Folder[]> {
  const listed = (await client.list({ statusQuery: { unseen: true } })).filter(holdsMail);
  const folders = listed.map((entry) => ({
    path: entry.path,
    name: entry.name,
    role: roleOf(entry),
    unread: entry.status?.unseen ?? 0,
  }));
  return folders.sort(
    (one, other) => ORDER.indexOf(one.role) - ORDER.indexOf(other.role) || one.path.localeCompare(other.path),
  );
}

export async function folderFor(client: ImapFlow, role: FolderRole): Promise<string | undefined> {
  return (await client.list()).filter(holdsMail).find((entry) => roleOf(entry) === role)?.path;
}
