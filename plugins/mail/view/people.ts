import type { Person } from "../shared/protocol.ts";

const NEEDS_QUOTES = /[,;:<>@"()[\]\\]/;

export const shortName = ({ name, address }: Person) => name || address;
export const fullName = ({ name, address }: Person) =>
  name ? `${NEEDS_QUOTES.test(name) ? JSON.stringify(name) : name} <${address}>` : address;
