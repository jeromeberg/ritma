import { join } from "node:path";
import type { AccountEntry, AccountSettings } from "../shared/protocol.ts";
import { type Account, completeAccount, openAccounts } from "./accounts.ts";
import { type Mailbox, openMailbox } from "./mailbox.ts";
import { type MessageRef, parseMessageId } from "./messageId.ts";
import { checkSending } from "./send.ts";
import { openTasks } from "./tasks.ts";
import { type Watcher, watchInbox } from "./watcher.ts";

export type Ring = (event: "received" | "assigned", agents: string[]) => void;
export type PostOffice = ReturnType<typeof openPostOffice>;
type Running = { mailbox: Mailbox; watcher: Watcher };

export function openPostOffice(folder: string, ring: Ring) {
  const accounts = openAccounts(join(folder, "accounts.json"));
  const tasks = openTasks(join(folder, "tasks.json"));
  const running = new Map<string, Running>();

  const ringFor = ({ agents }: Account, assignees: (string | null)[]) => {
    const chosen = [...new Set(assignees.filter((agent) => agent !== null))];
    if (chosen.length > 0) ring("assigned", chosen);
    if (assignees.includes(null)) ring("received", agents);
  };
  const stop = (id: string) => {
    running.get(id)?.watcher.stop();
    running.get(id)?.mailbox.close();
    running.delete(id);
  };
  const start = (account: Account) => {
    stop(account.id);
    running.set(account.id, {
      mailbox: openMailbox(account),
      watcher: watchInbox(account, tasks, { onReceived: (assignees) => ringFor(account, assignees) }),
    });
  };
  const describe = ({ password: _, ...account }: Account): AccountEntry => ({
    ...account,
    problem: running.get(account.id)?.watcher.problem() ?? null,
  });
  const mailboxOf = ({ id }: Account): Mailbox => running.get(id)!.mailbox;
  const placeOf = (account: Account, ref: MessageRef) => ({ mailbox: mailboxOf(account), ref });

  return {
    tasks,
    start() {
      for (const account of accounts.all()) {
        start(account);
        ringFor(account, tasks.waitingIn(account));
      }
    },
    list: () => accounts.all().map(describe),
    listFor: (agent: string) => accounts.of(agent).map(describe),
    openTasksFor: (agent: string) => tasks.openFor(agent, accounts.of(agent)),
    mailbox: (id: string) => mailboxOf(accounts.get(id)),
    mailboxFor: (address: string, agent: string) => mailboxOf(accounts.named(address, agent)),
    message(id: string) {
      const ref = parseMessageId(id);
      return placeOf(accounts.get(ref.account), ref);
    },
    messageFor(id: string, agent: string) {
      const ref = parseMessageId(id);
      return placeOf(accounts.getFor(ref.account, agent), ref);
    },
    assign(id: string, agent: string) {
      const { agents } = accounts.get(parseMessageId(id).account);
      if (!agents.includes(agent))
        throw new Error(`${agent} cannot use this mailbox. Choose one of: ${agents.join(", ")}`);
      tasks.assign(id, agent);
      ring("assigned", [agent]);
    },
    async save(settings: AccountSettings, newPassword: string): Promise<AccountEntry> {
      const password = newPassword || (settings.id ? accounts.get(settings.id).password : "");
      if (!password) throw new Error("Enter the password.");
      const account = completeAccount(settings, password);
      await Promise.all([openMailbox(account).check(), checkSending(account)]);
      accounts.save(account);
      tasks.releaseFrom(account);
      start(account);
      return describe(account);
    },
    remove(id: string) {
      stop(id);
      accounts.remove(id);
      tasks.removeAccount(id);
    },
    stop: () => [...running.keys()].forEach(stop),
  };
}
