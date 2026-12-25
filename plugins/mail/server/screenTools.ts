import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { answer, answerRemembered, ONLY_FOR_THE_SCREEN } from "../../common/server/results.ts";
import { MESSAGES_PER_PAGE } from "../shared/limits.ts";
import { listFolders } from "./folders.ts";
import {
  archiveMessage,
  downloadAttachment,
  type ListedPage,
  listMessages,
  markUnread,
  readMessage,
} from "./messages.ts";
import type { PostOffice } from "./postOffice.ts";

const id = z.string();
const address = z
  .string()
  .trim()
  .regex(/^[^\s@<>]+@[^\s@<>]+$/, "Enter the e-mail address.");
const serverAddress = z.object({ host: z.string().trim().toLowerCase(), port: z.number().int().min(1).max(65_535) });
const rule = z.object({
  field: z.enum(["to", "from", "subject"]),
  text: z.string().trim().min(1).max(200),
  agent: z.string(),
});
const settings = {
  id: id.optional(),
  provider: z.enum(["icloud", "gmail", "other"]),
  address,
  sender: z.string().trim().max(100),
  user: z.string().trim().max(200),
  imap: serverAddress.optional(),
  smtp: serverAddress.optional(),
  agents: z.array(z.string()).max(1_000),
  rules: z.array(rule).max(100),
};
const reading = { annotations: { readOnlyHint: true }, _meta: ONLY_FOR_THE_SCREEN };
const onlyRemembered = z.boolean().optional();
const changing = { _meta: ONLY_FOR_THE_SCREEN };

export function registerScreenTools(server: McpServer, office: PostOffice): void {
  const withTasks = ({ messages, ...page }: ListedPage) => ({
    ...page,
    messages: messages.map((entry) => ({ ...entry, task: office.tasks.of(entry.id) })),
  });

  server.registerTool("screen_accounts", reading, () => answer({ accounts: office.list() }));

  server.registerTool(
    "screen_save_account",
    { ...changing, inputSchema: { settings: z.object(settings), password: z.string().max(500) } },
    async ({ settings, password }) => answer(await office.save(settings, password)),
  );

  server.registerTool("screen_remove_account", { ...changing, inputSchema: { id } }, ({ id }) => {
    office.remove(id);
    return answer({});
  });

  server.registerTool(
    "screen_folders",
    { ...reading, inputSchema: { account: id, onlyRemembered } },
    async ({ account, onlyRemembered }) => {
      const mailbox = office.mailbox(account);
      const { folders } = mailbox.remembered;
      if (onlyRemembered) return answerRemembered(folders.get(account));
      return answer({ folders: folders.set(account, await mailbox.use(listFolders)) });
    },
  );

  server.registerTool(
    "screen_messages",
    {
      ...reading,
      inputSchema: {
        account: id,
        folder: z.string(),
        search: z.string().max(200).optional(),
        before: z.number().int().optional(),
        onlyRemembered,
      },
    },
    async ({ account, onlyRemembered, ...wanted }) => {
      const mailbox = office.mailbox(account);
      const { pages } = mailbox.remembered;
      const key = JSON.stringify([wanted.folder, wanted.search, wanted.before]);
      if (onlyRemembered) {
        const page = pages.get(key);
        return answerRemembered(page && withTasks(page));
      }
      return answer(withTasks(pages.set(key, await listMessages(mailbox, { ...wanted, count: MESSAGES_PER_PAGE }))));
    },
  );

  server.registerTool(
    "screen_message",
    { ...reading, inputSchema: { id, onlyRemembered } },
    async ({ id, onlyRemembered }) => {
      const { mailbox, ref } = office.message(id);
      const task = office.tasks.of(id);
      if (onlyRemembered) {
        const message = mailbox.remembered.messages.get(id);
        return answerRemembered(message && { ...message, task });
      }
      return answer({ ...(await readMessage(mailbox, ref)), task });
    },
  );

  server.registerTool(
    "screen_attachment",
    { ...reading, inputSchema: { id, part: z.string() } },
    async ({ id, part }) => {
      const { mailbox, ref } = office.message(id);
      const { name, data } = await downloadAttachment(mailbox, ref, part);
      return answer({ name, data: data.toString("base64") });
    },
  );

  server.registerTool(
    "screen_mark",
    { ...changing, inputSchema: { id, isUnread: z.boolean() } },
    async ({ id, isUnread }) => {
      const { mailbox, ref } = office.message(id);
      await markUnread(mailbox, ref, isUnread);
      return answer({});
    },
  );

  server.registerTool("screen_archive", { ...changing, inputSchema: { id } }, async ({ id }) => {
    const { mailbox, ref } = office.message(id);
    await archiveMessage(mailbox, ref);
    office.tasks.finish(id);
    return answer({});
  });

  server.registerTool("screen_finish", { ...changing, inputSchema: { id } }, ({ id }) => {
    office.tasks.finish(id);
    return answer({});
  });
}
