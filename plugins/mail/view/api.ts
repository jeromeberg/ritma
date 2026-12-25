import type { Host } from "../../common/view/host.ts";
import { recallWith } from "../../common/view/recallWith.ts";
import type { AccountEntry, AccountSettings, Folder, Message, MessagePage } from "../shared/protocol.ts";

export type Place = { account: string; folder: string };
export type Api = ReturnType<typeof createApi>;

export function createApi(host: Host) {
  const { callTool } = host;
  const recall = recallWith(host);
  return {
    host,
    accounts: async () => (await callTool<{ accounts: AccountEntry[] }>("screen_accounts", {})).accounts,
    saveAccount: (settings: AccountSettings, password: string) =>
      callTool<AccountEntry>("screen_save_account", { settings, password }),
    removeAccount: (id: string) => callTool("screen_remove_account", { id }),
    folders: async (account: string) => (await callTool<{ folders: Folder[] }>("screen_folders", { account })).folders,
    recallFolders: (account: string) => recall<Folder[]>("screen_folders", { account }),
    recallMessages: (place: Place, search: string) =>
      recall<MessagePage>("screen_messages", { ...place, ...(search ? { search } : {}) }),
    recallMessage: (id: string) => recall<Message>("screen_message", { id }),
    messages: (place: Place, search: string, before?: number) =>
      callTool<MessagePage>("screen_messages", {
        ...place,
        ...(search ? { search } : {}),
        ...(before ? { before } : {}),
      }),
    message: (id: string) => callTool<Message>("screen_message", { id }),
    attachment: (id: string, part: string) =>
      callTool<{ name: string; data: string }>("screen_attachment", { id, part }),
    mark: (id: string, isUnread: boolean) => callTool("screen_mark", { id, isUnread }),
    archive: (id: string) => callTool("screen_archive", { id }),
    finish: (id: string) => callTool("screen_finish", { id }),
  };
}
