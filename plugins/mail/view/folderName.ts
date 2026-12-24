import type { Folder, FolderRole } from "../shared/protocol.ts";

const NAMES: Record<FolderRole, string> = {
  inbox: "Inbox",
  drafts: "Drafts",
  sent: "Sent",
  archive: "Archive",
  junk: "Junk",
  trash: "Trash",
};

export const folderName = ({ role, name }: Pick<Folder, "role" | "name">) => (role ? NAMES[role] : name);
