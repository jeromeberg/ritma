import type { ProviderId, ServerAddress } from "./protocol.ts";

type Provider = { name: string; passwordHelp?: string; imap?: ServerAddress; smtp?: ServerAddress };

export const PROVIDERS: Record<ProviderId, Provider> = {
  icloud: {
    name: "iCloud",
    passwordHelp: "https://support.apple.com/102654",
    imap: { host: "imap.mail.me.com", port: 993 },
    smtp: { host: "smtp.mail.me.com", port: 587 },
  },
  gmail: {
    name: "Gmail",
    passwordHelp: "https://support.google.com/accounts/answer/185833",
    imap: { host: "imap.gmail.com", port: 993 },
    smtp: { host: "smtp.gmail.com", port: 465 },
  },
  other: { name: "Another provider" },
};
