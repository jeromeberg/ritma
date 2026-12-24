export type ProviderId = "icloud" | "gmail" | "other";
export type ServerAddress = { host: string; port: number };
export type Rule = { field: "to" | "from" | "subject"; text: string; agent: string };
export type AccountSettings = {
  id?: string;
  provider: ProviderId;
  address: string;
  sender: string;
  user: string;
  imap?: ServerAddress;
  smtp?: ServerAddress;
  agents: string[];
  rules: Rule[];
};
export type AccountEntry = Required<AccountSettings> & { problem: string | null };

export type FolderRole = "inbox" | "drafts" | "sent" | "archive" | "junk" | "trash";
export type Folder = { path: string; name: string; role: FolderRole | null; unread: number };

export type Person = { name: string; address: string };
export type MessageEntry = {
  id: string;
  from: Person[];
  to: Person[];
  subject: string;
  date: string;
  isUnread: boolean;
  hasAttachments: boolean;
  task: Task | null;
};
export type Task = { agent: string | null };
export type MessagePage = { messages: MessageEntry[]; total: number; next: number | null };
export type Attachment = { part: string; name: string; type: string; size: number };
export type Message = MessageEntry & {
  cc: Person[];
  replyTo: Person[];
  text: string;
  isCut: boolean;
  attachments: Attachment[];
  messageId: string;
  references: string[];
  isAutomatic: boolean;
};

export type FileContent = { name: string; data: string };
export type OutgoingMessage = {
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  text: string;
  replyTo?: string;
  files: FileContent[];
};
