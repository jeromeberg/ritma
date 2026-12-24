import { z } from "zod";
import type { ToolDefinition } from "../runtime/types.ts";
import { builtinTool } from "./define.ts";
import type { Workspace } from "./workspace.ts";

const DEFAULT_TIMEOUT_SECONDS = 120;
const MAX_TIMEOUT_SECONDS = 1_800;

const COMPUTER_NOTE =
  "You have your own computer: a Debian machine where you are a normal user with passwordless sudo. Install what you need, for example with " +
  "`sudo apt-get update && sudo apt-get install -y ffmpeg`. Installed programs and files stay, also after a restart, but services do not start again by themselves. " +
  "The internet works; the user's private network and server are blocked, and no firewall change can undo that. Disk space is shared with the server, so remove what you no longer need. ";

export function shellTool(workspace: Workspace): ToolDefinition {
  return builtinTool({
    name: "shell",
    description: `Run a bash command in your working directory. ${workspace.computer ? COMPUTER_NOTE : ""}Network access: ${workspace.network ? "yes" : "no"}. The last 50 KB of output are returned.`,
    parameters: z.object({
      command: z.string().min(1),
      timeout_seconds: z.number().int().min(1).max(MAX_TIMEOUT_SECONDS).default(DEFAULT_TIMEOUT_SECONDS),
    }),
    effect: workspace.network ? "outside" : "workspace",
    repeatable: false,
    async execute({ command, timeout_seconds }, { conversationId, signal, stream }) {
      const { code } = await workspace.run(conversationId, {
        argv: ["bash", "-c", command],
        timeoutSeconds: timeout_seconds,
        signal,
        onOutput: stream,
      });
      if (code === 124) stream(`\n[timed out after ${timeout_seconds} seconds]`);
      else if (code !== 0) stream(`\n[exit code ${code}]`);
      return { isError: code !== 0 };
    },
  });
}
