import { fromBase64, toBase64 } from "../../common/view/base64.ts";
import type { Host } from "../../common/view/host.ts";
import type { ExportedFile, FileFormat, OpenedSpreadsheet, SpreadsheetEntry } from "../shared/protocol.ts";
import type { Remote } from "./sync.ts";

export type Api = ReturnType<typeof createApi>;

export function createApi(host: Host) {
  const region = () => ({
    locale: host.context.locale ?? navigator.language,
    timeZone: host.context.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
  const read = async (id: string, format: FileFormat, worksheet = 0) => {
    const { name, data } = await host.callTool<ExportedFile>("screen_export", { id, format, worksheet });
    return { name, data: fromBase64(data).buffer };
  };
  return {
    describePage: host.describePage,
    list: async () =>
      (await host.callTool<{ spreadsheets?: SpreadsheetEntry[] }>("list_spreadsheets", {})).spreadsheets ?? [],
    open: (id: string) => host.callTool<OpenedSpreadsheet>("screen_open", { id }),
    create: (name: string) => host.callTool<SpreadsheetEntry>("screen_create", { name, ...region() }),
    rename: (id: string, name: string) => host.callTool<SpreadsheetEntry>("screen_rename", { id, name }),
    duplicate: (id: string) => host.callTool<SpreadsheetEntry>("screen_duplicate", { id }),
    remove: (id: string) => host.callTool("screen_delete", { id }),
    importFile: (name: string, data: ArrayBuffer) =>
      host.callTool<SpreadsheetEntry>("screen_import", { name, data: toBase64(new Uint8Array(data)), ...region() }),
    download: async (id: string, format: FileFormat, worksheet?: number) => {
      const file = await read(id, format, worksheet);
      await host.download(file.name, file.data);
    },
    saveToFiles: async (id: string, format: FileFormat, worksheet?: number) => {
      const file = await read(id, format, worksheet);
      return host.saveFile(file.name, file.data);
    },
    remote: (id: string): Remote => ({
      pull: (revision) => host.callTool("screen_pull", { id, revision }),
      push: (push) => host.callTool("screen_push", { id, ...push }),
    }),
  };
}
