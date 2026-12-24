import { setTimeout as sleep } from "node:timers/promises";
import type { ImapFlow } from "imapflow";
import type { Account } from "./accounts.ts";
import { connectImap, MailboxProblem } from "./imapClient.ts";
import { entriesOf, type Listed } from "./messages.ts";
import type { Tasks } from "./tasks.ts";

const INBOX = "INBOX";
const FIRST_RETRY_MS = 5_000;
const LONGEST_RETRY_MS = 10 * 60_000;
const RENEW_IDLE_MS = 5 * 60_000;

type Listeners = { onReceived: (assignees: (string | null)[]) => void };
export type Watcher = { problem(): string | null; stop(): void };

const isOwn =
  ({ address }: Account) =>
  ({ from }: Listed) =>
    from.some((person) => person.address.toLowerCase() === address.toLowerCase());

export function watchInbox(account: Account, tasks: Tasks, { onReceived }: Listeners): Watcher {
  const stopping = new AbortController();
  let problem: string | null = null;
  let current: ImapFlow | undefined;

  const readNew = async (client: ImapFlow) => {
    if (!client.mailbox) return;
    const uidValidity = String(client.mailbox.uidValidity);
    const known = tasks.positionOf(account.id);
    if (known?.uidValidity !== uidValidity) {
      tasks.receive(account, [], { uidValidity, lastUid: client.mailbox.uidNext - 1 });
      return;
    }
    const uids = ((await client.search({ uid: `${known.lastUid + 1}:*` }, { uid: true })) || []).filter(
      (uid) => uid > known.lastUid,
    );
    if (uids.length === 0) return;
    const messages = await entriesOf(client, { account: account.id, uidValidity, folder: INBOX }, uids);
    const isFromThisMailbox = isOwn(account);
    const received = messages.filter((message) => !isFromThisMailbox(message)).reverse();
    onReceived(tasks.receive(account, received, { uidValidity, lastUid: Math.max(...uids) }));
  };

  const watch = async () => {
    const client = await connectImap(account);
    current = client;
    if (stopping.signal.aborted) return;
    const closed = new Promise<void>((resolve) => client.once("close", resolve));
    let reading = Promise.resolve();
    const readInTurn = () => {
      reading = reading.then(() => readNew(client)).catch(() => client.close());
    };
    client.on("exists", readInTurn);
    await client.mailboxOpen(INBOX, { readOnly: true });
    problem = null;
    readInTurn();
    await closed;
  };

  const keepWatching = async () => {
    let pause = FIRST_RETRY_MS;
    while (!stopping.signal.aborted) {
      const startedAt = Date.now();
      try {
        await watch();
      } catch (error) {
        if (stopping.signal.aborted) return;
        problem = error instanceof Error ? error.message : String(error);
        if (error instanceof MailboxProblem && error.isSignIn) pause = LONGEST_RETRY_MS;
      }
      current?.close();
      if (Date.now() - startedAt > RENEW_IDLE_MS) pause = FIRST_RETRY_MS;
      await sleep(pause, undefined, { signal: stopping.signal, ref: false });
      pause = Math.min(pause * 2, LONGEST_RETRY_MS);
    }
  };
  void keepWatching().catch(() => undefined);
  return {
    problem: () => problem,
    stop() {
      stopping.abort();
      current?.close();
    },
  };
}
