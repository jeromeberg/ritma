import { createTransport } from "nodemailer";
import addressparser from "nodemailer/lib/addressparser";
import MailComposer from "nodemailer/lib/mail-composer";
import { MAX_FILE_BYTES, MAX_RECIPIENTS } from "../shared/limits.ts";
import type { FileContent, OutgoingMessage } from "../shared/protocol.ts";
import type { Account } from "./accounts.ts";
import { describeProblem } from "./connectionProblem.ts";
import { folderFor } from "./folders.ts";
import type { Mailbox } from "./mailbox.ts";
import { parseMessageId } from "./messageId.ts";
import { readMessage } from "./messages.ts";

const SECURE_PORT = 465;
const TIMEOUT_MS = 30_000;
const SAVES_SENT_MAIL_ITSELF = "smtp.gmail.com";
const ADDRESS = /^[^\s@<>,;]+@[^\s@<>,;]+$/;

type Checked = { name: string; address: string };

function openTransport({ smtp, user, password }: Account) {
  const secure = smtp.port === SECURE_PORT;
  return createTransport({
    ...smtp,
    secure,
    requireTLS: !secure,
    auth: { user, pass: password },
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
}

export async function checkSending(account: Account): Promise<void> {
  const transport = openTransport(account);
  try {
    await transport.verify();
  } catch (error) {
    throw new Error(describeProblem(error, account, account.smtp.host));
  } finally {
    transport.close();
  }
}

function readAddress(text: string): Checked {
  const [first, ...others] = addressparser(text, { flatten: true });
  if (!first || others.length > 0 || !ADDRESS.test(first.address))
    throw new Error(`"${text}" is not one e-mail address.`);
  return { name: first.name, address: first.address };
}

function toAttachment({ name, data }: FileContent) {
  const content = Buffer.from(data, "base64");
  return { filename: name, content };
}

async function answeredHeaders(mailbox: Mailbox, id: string | undefined) {
  if (!id) return {};
  const ref = parseMessageId(id);
  if (ref.account !== mailbox.account.id) throw new Error("Answer from the mailbox that received the message.");
  const { messageId, references } = await readMessage(mailbox, ref);
  return messageId ? { inReplyTo: messageId, references: [...references, messageId] } : {};
}

async function keepCopy(mailbox: Mailbox, raw: Buffer): Promise<boolean> {
  if (mailbox.account.smtp.host === SAVES_SENT_MAIL_ITSELF) return true;
  try {
    return await mailbox.use(async (client) => {
      const folder = await folderFor(client, "sent");
      return folder !== undefined && (await client.append(folder, raw, ["\\Seen"])) !== false;
    });
  } catch {
    return false;
  }
}

export async function sendMessage(
  mailbox: Mailbox,
  message: OutgoingMessage,
): Promise<{ recipients: string[]; hasCopy: boolean }> {
  const { account } = mailbox;
  const [to, cc, bcc] = [message.to, message.cc, message.bcc].map((list) => list.map(readAddress)) as [
    Checked[],
    Checked[],
    Checked[],
  ];
  const recipients = [...to, ...cc, ...bcc].map(({ address }) => address);
  if (recipients.length === 0) throw new Error("Give at least one recipient.");
  if (recipients.length > MAX_RECIPIENTS) throw new Error(`A message can have at most ${MAX_RECIPIENTS} recipients.`);
  const attachments = message.files.map(toAttachment);
  if (attachments.reduce((sum, { content }) => sum + content.length, 0) > MAX_FILE_BYTES)
    throw new Error(`The attachments can have at most ${MAX_FILE_BYTES / 1024 / 1024} MB together.`);
  const headers = await answeredHeaders(mailbox, message.replyTo);
  const raw = await new MailComposer({
    from: { name: account.sender, address: account.address },
    to,
    cc,
    bcc,
    subject: message.subject,
    text: message.text,
    attachments,
    ...headers,
    disableFileAccess: true,
    disableUrlAccess: true,
  })
    .compile()
    .build();
  const transport = openTransport(account);
  try {
    await transport.sendMail({ envelope: { from: account.address, to: recipients }, raw });
  } catch (error) {
    throw new Error(describeProblem(error, account, account.smtp.host));
  } finally {
    transport.close();
  }
  return { recipients, hasCopy: await keepCopy(mailbox, raw) };
}
