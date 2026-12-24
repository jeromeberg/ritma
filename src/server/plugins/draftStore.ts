import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import type { McpTool } from "../../shared/types.ts";
import { replaceFolder, writeFolder } from "../config/editPlugin.ts";
import { type PluginConfig, readPlugin } from "../config/plugin.ts";
import { diskFolder, type PluginFiles } from "../config/pluginFolder.ts";
import { serverIdentifier } from "../config/names.ts";
import { writeWhole } from "../config/writeWhole.ts";

const details = z.object({
  agentId: z.string(),
  submittedAt: z.number(),
  tools: z.array(z.object({ name: z.string(), title: z.string(), description: z.string(), readOnly: z.boolean() })),
});
type Details = z.infer<typeof details>;
export type StoredDraft = Details & { plugin: PluginConfig };

export type DraftStore = {
  load(): Promise<StoredDraft[]>;
  save(id: string, files: PluginFiles, details: Details): Promise<StoredDraft>;
  setTools(id: string, tools: McpTool[]): Promise<StoredDraft>;
  remove(id: string): void;
};

const DETAILS_FILE = "draft.json";
const FILES_FOLDER = "files";

export function openDraftStore(stateDirectory: string): DraftStore {
  const directory = join(stateDirectory, "plugin-drafts");
  const detailsPath = (id: string) => join(directory, id, DETAILS_FILE);
  const readDetails = (id: string) => details.parse(JSON.parse(readFileSync(detailsPath(id), "utf8")));
  const read = async (id: string): Promise<StoredDraft> => ({
    ...readDetails(id),
    plugin: await readPlugin(id, diskFolder(join(directory, id, FILES_FOLDER))),
  });
  return {
    async load() {
      const ids = existsSync(directory)
        ? readdirSync(directory).filter((id) => serverIdentifier.safeParse(id).success)
        : [];
      const drafts = await Promise.all(ids.map((id) => read(id).catch(() => undefined)));
      return drafts.filter((draft) => draft !== undefined);
    },
    save(id, files, about) {
      replaceFolder(join(directory, id), stateDirectory, (next) => {
        writeFolder(join(next, FILES_FOLDER), files);
        writeFileSync(join(next, DETAILS_FILE), JSON.stringify(about));
      });
      return read(id);
    },
    setTools(id, tools) {
      writeWhole(detailsPath(id), JSON.stringify({ ...readDetails(id), tools }));
      return read(id);
    },
    remove: (id) => replaceFolder(join(directory, id), stateDirectory, null),
  };
}
