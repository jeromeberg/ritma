const MAX_LENGTH = 30;

export function slugWhileTyping(name: string): string {
  const plain = name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
  return plain
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-/, "")
    .slice(0, MAX_LENGTH);
}

export const slugFrom = (name: string) => slugWhileTyping(name).replace(/-$/, "");
