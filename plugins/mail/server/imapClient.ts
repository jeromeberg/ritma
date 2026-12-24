import { ImapFlow } from "imapflow";
import type { Account } from "./accounts.ts";
import { describeProblem, isSignInProblem } from "./connectionProblem.ts";

const CONNECT_TIMEOUT_MS = 20_000;
const SECURE_PORT = 993;
const LISTEN_AFTER_MS = 250;

export class MailboxProblem extends Error {
  readonly isSignIn: boolean;
  constructor(message: string, isSignIn: boolean) {
    super(message);
    this.isSignIn = isSignIn;
  }
}

const userNames = ({ provider, user }: Account) =>
  provider === "icloud" ? [...new Set([user, user.split("@")[0]!])] : [user];

async function connectAs(user: string, { imap, password }: Account): Promise<ImapFlow> {
  const secure = imap.port === SECURE_PORT;
  const client = new ImapFlow({
    ...imap,
    secure,
    ...(secure ? {} : { doSTARTTLS: true }),
    auth: { user, pass: password },
    logger: false,
    autoIdleDelay: LISTEN_AFTER_MS,
    connectionTimeout: CONNECT_TIMEOUT_MS,
    greetingTimeout: CONNECT_TIMEOUT_MS,
  });
  client.on("error", () => client.close());
  await client.connect();
  return client;
}

export async function connectImap(account: Account): Promise<ImapFlow> {
  let failure: unknown;
  for (const user of userNames(account)) {
    try {
      return await connectAs(user, account);
    } catch (error) {
      failure = error;
      if (!isSignInProblem(error)) break;
    }
  }
  throw new MailboxProblem(describeProblem(failure, account, account.imap.host), isSignInProblem(failure));
}
