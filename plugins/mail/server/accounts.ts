import { randomBytes } from "node:crypto";
import { openJsonFile } from "../../common/server/jsonFile.ts";
import type { AccountEntry, AccountSettings, ServerAddress } from "../shared/protocol.ts";
import { PROVIDERS } from "../shared/providers.ts";

export type Account = Omit<AccountEntry, "problem"> & { password: string };
type Accounts = ReturnType<typeof openAccounts>;
export type { Accounts };

const newId = () => randomBytes(4).toString("hex");

function serverOf(kind: "imap" | "smtp", settings: AccountSettings): ServerAddress {
  const server = PROVIDERS[settings.provider][kind] ?? settings[kind];
  if (!server?.host) throw new Error("Enter the servers for incoming and outgoing mail.");
  return server;
}

export function completeAccount({ id, ...settings }: AccountSettings, password: string): Account {
  const agents = [...new Set(settings.agents)];
  return {
    ...settings,
    id: id ?? newId(),
    user: settings.user || settings.address,
    imap: serverOf("imap", settings),
    smtp: serverOf("smtp", settings),
    agents,
    rules: settings.rules.filter(({ agent }) => agents.includes(agent)),
    password,
  };
}

export function openAccounts(path: string) {
  const file = openJsonFile<{ accounts: Account[] }>(path, { accounts: [] });
  const all = () => file.content.accounts;
  const get = (id: string): Account => {
    const account = all().find((each) => each.id === id);
    if (!account) throw new Error("This mailbox was removed.");
    return account;
  };
  const of = (agent: string) => all().filter(({ agents }) => agents.includes(agent));
  return {
    all,
    get,
    of,
    named(address: string, agent: string): Account {
      const allowed = of(agent);
      const account = allowed.find((each) => each.address.toLowerCase() === address.trim().toLowerCase());
      if (account) return account;
      const list = allowed.map((each) => each.address).join(", ");
      throw new Error(
        list
          ? `You cannot use the mailbox ${address}. You can use: ${list}`
          : "You cannot use any mailbox yet. The user chooses this on the Mail page, in the settings of a mailbox.",
      );
    },
    getFor(id: string, agent: string): Account {
      const account = of(agent).find((each) => each.id === id);
      if (!account) throw new Error("You cannot use the mailbox of this message.");
      return account;
    },
    save(account: Account) {
      const isTaken = all().some(
        ({ id, address }) => id !== account.id && address.toLowerCase() === account.address.toLowerCase(),
      );
      if (isTaken) throw new Error(`${account.address} is already set up.`);
      const index = all().findIndex(({ id }) => id === account.id);
      if (index < 0) all().push(account);
      else all()[index] = account;
      file.save();
    },
    remove(id: string) {
      file.content.accounts = all().filter((each) => each.id !== id);
      file.save();
    },
  };
}
