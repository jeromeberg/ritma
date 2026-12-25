import { z } from "zod";
import type { ToolContext, ToolDefinition, ToolOutput } from "../runtime/types.ts";
import { builtinTool } from "./define.ts";
import { replaceOnce } from "../config/textEdit.ts";
import type { Workspace } from "./workspace.ts";

const TIMEOUT_SECONDS = 30;
const MAX_READ_BYTES = 200_000;
const DEFAULT_LINES = 1_000;
const MAX_ENTRIES = 1_000;
const LIST_FOLDER =
  'cd -- "$1" && find . -mindepth 1 -maxdepth 1 \\( -type d -printf "%f/\\n" \\) -o -printf "%f (%s bytes)\\n"';

const path = z.string().min(1).describe("Relative to your working directory, or absolute");

type FileAccess = {
  list(folder: string, context: ToolContext): Promise<string>;
  read(file: string, context: ToolContext): Promise<string>;
  write(file: string, content: string, context: ToolContext): Promise<void>;
};

function fileAccess(workspace: Workspace): FileAccess {
  const run = async (script: string, file: string, context: ToolContext, input?: string) => {
    const argv = ["sh", "-c", script, "file", file];
    const { code, stdout, stderr } = await workspace.run(context.conversationId, {
      argv,
      timeoutSeconds: TIMEOUT_SECONDS,
      signal: context.signal,
      input,
    });
    if (code !== 0) throw new Error(stderr.trim() || `Could not access ${file}`);
    return stdout;
  };
  return {
    list: (folder, context) => run(LIST_FOLDER, folder, context),
    read: (file, context) =>
      run(
        `size=$(wc -c < "$1") || exit 1; [ "$size" -le ${MAX_READ_BYTES} ] || { echo "The file has $size bytes; read part of it with the shell" >&2; exit 1; }; cat "$1"`,
        file,
        context,
      ),
    write: async (file, content, context) =>
      void (await run('mkdir -p "$(dirname "$1")" && cat > "$1"', file, context, content)),
  };
}

function selectLines(content: string, start: number, count: number): ToolOutput {
  const lines = content.split("\n");
  const selected = lines.slice(start - 1, start - 1 + count);
  const last = start - 1 + selected.length;
  const note = last < lines.length ? `\n[lines ${start}-${last} of ${lines.length}]` : "";
  return { text: selected.join("\n") + note };
}

function describeEntries(listing: string): ToolOutput {
  const entries = listing.split("\n").filter(Boolean).sort();
  if (entries.length === 0) return { text: "This folder is empty." };
  const note = entries.length > MAX_ENTRIES ? `\n[the first ${MAX_ENTRIES} of ${entries.length}]` : "";
  return { text: entries.slice(0, MAX_ENTRIES).join("\n") + note };
}

export function fileTools(workspace: Workspace): ToolDefinition[] {
  const files = fileAccess(workspace);
  return [
    builtinTool({
      name: "list_files",
      description:
        "List the files and folders in one folder of your workspace. Folders end in /. " +
        "/workspace/chat holds the files of your main chat, /workspace/threads those of each thread.",
      parameters: z.object({ path: path.default(".") }),
      effect: "none",
      repeatable: true,
      execute: async (args, context) => describeEntries(await files.list(args.path, context)),
    }),
    builtinTool({
      name: "read_file",
      description: "Read a text file from your workspace.",
      parameters: z.object({
        path,
        start_line: z.number().int().min(1).default(1),
        line_count: z.number().int().min(1).default(DEFAULT_LINES),
      }),
      effect: "none",
      repeatable: true,
      execute: async (args, context) =>
        selectLines(await files.read(args.path, context), args.start_line, args.line_count),
    }),
    builtinTool({
      name: "write_file",
      description: "Create or overwrite a text file in your workspace.",
      parameters: z.object({ path, content: z.string() }),
      effect: "workspace",
      repeatable: true,
      async execute(args, context) {
        await files.write(args.path, args.content, context);
        return { text: `Wrote ${args.path}` };
      },
    }),
    builtinTool({
      name: "edit_file",
      description: "Replace one exact piece of text in a file. old_text must occur exactly once.",
      parameters: z.object({ path, old_text: z.string().min(1), new_text: z.string() }),
      effect: "workspace",
      repeatable: false,
      async execute(args, context) {
        const content = await files.read(args.path, context);
        await files.write(args.path, replaceOnce(content, args.old_text, args.new_text), context);
        return { text: `Edited ${args.path}` };
      },
    }),
  ];
}
