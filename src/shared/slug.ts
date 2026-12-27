import { simplify } from "./simplify.ts";

const MAX_LENGTH = 30;

export function slugWhileTyping(name: string): string {
  return simplify(name)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-/, "")
    .slice(0, MAX_LENGTH);
}

export const slugFrom = (name: string) => slugWhileTyping(name).replace(/-$/, "");
