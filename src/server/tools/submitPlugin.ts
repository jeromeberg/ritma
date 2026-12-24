import { posix } from "node:path";
import { z } from "zod";
import type { App } from "../app.ts";
import { MAX_PLUGIN_BYTES, MAX_PLUGIN_FILES } from "../config/pluginFolder.ts";
import { serverIdentifier } from "../config/names.ts";
import { workspaceFiles } from "../files/files.ts";
import { cutText } from "../mcp/cutText.ts";
import type { SubmittedDraft } from "../plugins/drafts.ts";
import type { ToolDefinition } from "../runtime/types.ts";
import { agentOf, sandboxOf, threadOfConversation, workingDirectory } from "../threads/lookup.ts";
import { builtinTool } from "./define.ts";
import { markUntrusted } from "./untrusted.ts";

const NEXT_STEP =
  "The user can now review, try and install it. You cannot install it yourself. Submit it again to replace this draft.";

function describe(id: string, { tools, problem, note }: SubmittedDraft): string {
  const source = `plugin draft ${id}`;
  const result =
    problem !== undefined
      ? `The server did not start:\n${markUntrusted(source, cutText(problem))}`
      : tools.length > 0
        ? `Its tools:\n${markUntrusted(source, cutText(tools.map(({ name, description }) => `${name}: ${description}`).join("\n")))}`
        : note;
  return [`The draft ${id} was saved.`, result, NEXT_STEP].join("\n");
}

export function submitPluginTool(app: App, agentId: string): ToolDefinition {
  return builtinTool({
    name: "submit_plugin",
    description:
      "Submit a plugin you built in your workspace as a draft for the user to review. The folder holds plugin.yaml, view.html (its page) and optionally skill.md, README.md, images/ and server/. " +
      "Its server is started once, without network and with placeholder keys, and you get its tools or the error; one with its own image is only started by the user. Read the documentation page about plugins first.",
    parameters: z.object({
      folder: z.string().min(1).describe("The folder of the plugin, relative to your working directory"),
      id: serverIdentifier.describe("The id of the plugin: a new one, or that of an installed plugin to update it"),
    }),
    effect: "workspace",
    repeatable: false,
    async execute({ folder, id }, { conversationId }) {
      const thread = threadOfConversation(app, conversationId);
      const files = await workspaceFiles(app.containers, sandboxOf(app, agentOf(app, thread))).collect(
        posix.resolve(workingDirectory(thread), folder),
        MAX_PLUGIN_FILES,
        MAX_PLUGIN_BYTES,
      );
      const submitted = await app.drafts.submit(id, files, agentId);
      return { text: describe(id, submitted), isError: submitted.problem !== undefined };
    },
  });
}
