import { globSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import type { ToolDefinition } from "../runtime/types.ts";
import { builtinTool } from "./define.ts";

const GUIDE_DIRECTORY = fileURLToPath(new URL("../../../docs/guide", import.meta.url));

const documentationTopics = (): string[] =>
  globSync("*.md", { cwd: GUIDE_DIRECTORY })
    .map((file) => basename(file, ".md"))
    .sort();

export function documentationTools(): ToolDefinition[] {
  const topics = documentationTopics();
  if (topics.length === 0) return [];
  return [
    builtinTool({
      name: "read_documentation",
      description:
        "Read one page of this application's documentation. Read the matching page before you change configuration: it explains the file formats.",
      parameters: z.object({ topic: z.enum(topics) }),
      effect: "none",
      repeatable: true,
      execute: async ({ topic }) => ({ text: readFileSync(join(GUIDE_DIRECTORY, `${topic}.md`), "utf8") }),
    }),
  ];
}
