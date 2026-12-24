import { posix } from "node:path";
import { Readable } from "node:stream";
import { buffer } from "node:stream/consumers";
import type { App } from "../app.ts";
import { workspaceFiles } from "../files/files.ts";
import { FILE_TOO_LARGE, type FileExchange, MAX_FILE_BYTES } from "../mcp/agentTools.ts";
import { agentOf, hasWorkspace, sandboxOf, threadOfConversation, workingDirectory } from "./lookup.ts";
import { countWorkspaceChange } from "./workspaceChange.ts";

const NO_WORKSPACE =
  "You have no workspace, so you cannot exchange files with a plugin or a connector. The user can give you the shell or files tool.";

export function fileExchange(app: App): FileExchange {
  const placeOf = (conversationId: number) => {
    const thread = threadOfConversation(app, conversationId);
    const agent = agentOf(app, thread);
    if (!hasWorkspace(agent)) throw new Error(NO_WORKSPACE);
    return { agent, directory: workingDirectory(thread), files: workspaceFiles(app.containers, sandboxOf(app, agent)) };
  };
  return {
    async read(conversationId, path, signal) {
      const { directory, files } = placeOf(conversationId);
      const stopped = new AbortController();
      const { size, content } = await files.open(
        posix.resolve(directory, path),
        AbortSignal.any([signal, stopped.signal]),
      );
      if (size <= MAX_FILE_BYTES) return buffer(content);
      stopped.abort();
      content.destroy();
      throw new Error(FILE_TOO_LARGE);
    },
    async save(conversationId, name, data) {
      if (data.length > MAX_FILE_BYTES) throw new Error(FILE_TOO_LARGE);
      const { agent, directory, files } = placeOf(conversationId);
      const saved = await files.save(directory, name, data.length, Readable.from([data]));
      countWorkspaceChange(app, agent.id);
      return posix.join(directory, saved.name);
    },
  };
}
