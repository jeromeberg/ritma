export type Contact = { id: string; name: string; description: string; chatId: string };

export type Mention = { id: string; message: string; contact: Contact | undefined };

export function matchingContacts(text: string, contacts: Contact[]): Contact[] {
  const typed = /^@(\S*)$/.exec(text)?.[1]?.toLowerCase();
  return typed === undefined
    ? []
    : contacts.filter(({ id, name }) => id.toLowerCase().startsWith(typed) || name.toLowerCase().startsWith(typed));
}

export function parseMention(text: string, contacts: Contact[]): Mention | undefined {
  const match = /^@(\S+)(?:\s+([\s\S]*))?$/.exec(text);
  if (!match) return undefined;
  const id = match[1]!.toLowerCase();
  return { id, message: (match[2] ?? "").trim(), contact: contacts.find((contact) => contact.id.toLowerCase() === id) };
}
