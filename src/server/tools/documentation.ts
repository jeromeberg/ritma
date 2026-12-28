import { globSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { parseSkill } from "../config/skill.ts";
import type { ToolDefinition } from "../runtime/types.ts";
import { builtinTool } from "./define.ts";

const GUIDE_DIRECTORY = fileURLToPath(new URL("../../../docs/guide", import.meta.url));

const documentationTopics = (): string[] =>
  globSync("*.md", { cwd: GUIDE_DIRECTORY })
    .map((file) => basename(file, ".md"))
    .sort();

const readTopic = (topic: string) => parseSkill(readFileSync(join(GUIDE_DIRECTORY, `${topic}.md`), "utf8"));

const describeTopics = (topics: string[]): string =>
  topics.map((topic) => `- ${topic}: ${readTopic(topic).description}`).join("\n");

export function documentationTools(): ToolDefinition[] {
  const topics = documentationTopics();
  if (topics.length === 0) return [];
  return [
    builtinTool({
      name: "read_documentation",
      description:
        'Read one page of this application\'s documentation. It is written for the user: in it, "you" is the user and "the agent" is you. ' +
        "Read the matching page before you change configuration or explain the application. A link such as threads.md is the topic threads. " +
        `The pages:\n${describeTopics(topics)}`,
      parameters: z.object({ topic: z.enum(topics) }),
      effect: "none",
      repeatable: true,
      execute: async ({ topic }) => ({ text: readTopic(topic).instructions }),
    }),
  ];
}
