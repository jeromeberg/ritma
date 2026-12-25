import type { ImapFlow } from "imapflow";
import type { Account } from "./accounts.ts";
import { connectImap } from "./imapClient.ts";
import { createRemembered } from "./remembered.ts";

const CLOSE_AFTER_MS = 2 * 60_000;

export type Mailbox = ReturnType<typeof openMailbox>;

export function openMailbox(account: Account) {
  let connecting: Promise<ImapFlow> | undefined;
  let closing: NodeJS.Timeout | undefined;

  const disconnect = () => {
    clearTimeout(closing);
    const previous = connecting;
    connecting = undefined;
    void previous?.then((client) => client.logout()).catch(() => undefined);
  };
  const connect = (): Promise<ImapFlow> => {
    const previous = connecting?.catch(() => undefined) ?? Promise.resolve(undefined);
    connecting = previous.then((client) => (client?.usable ? client : connectImap(account)));
    return connecting;
  };
  const use = async <Result>(work: (client: ImapFlow) => Promise<Result>): Promise<Result> => {
    clearTimeout(closing);
    try {
      return await work(await connect());
    } finally {
      clearTimeout(closing);
      closing = setTimeout(disconnect, CLOSE_AFTER_MS).unref();
    }
  };
  const inFolder = <Result>(folder: string, work: (client: ImapFlow, uidValidity: string) => Promise<Result>) =>
    use(async (client) => {
      const lock = await client.getMailboxLock(folder);
      try {
        await client.noop();
        return await work(client, client.mailbox ? String(client.mailbox.uidValidity) : "");
      } finally {
        lock.release();
      }
    });
  const check = async () => {
    await use(async (client) => client.noop());
    disconnect();
  };
  return { account, remembered: createRemembered(), use, inFolder, check, close: disconnect };
}
