import { parse, stringify } from "yaml";
import { z } from "zod";
import type { Skill } from "./schema.ts";

const MAX_CHARACTERS = 40_000;
const MAX_DESCRIPTION = 500;
const FRONTMATTER = /^---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(?:\r?\n|$)/;
const frontmatterSchema = z.looseObject({ description: z.string().trim().min(1).optional() });

function firstLine(instructions: string): string | undefined {
  return instructions
    .split("\n")
    .map((line) => line.replace(/^#+\s*/, "").trim())
    .find(Boolean);
}

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim().slice(0, MAX_DESCRIPTION);

export function parseSkill(text: string): Skill {
  if (text.length > MAX_CHARACTERS) throw new Error(`It has ${text.length} characters; the limit is ${MAX_CHARACTERS}`);
  const match = FRONTMATTER.exec(text);
  const { description } = frontmatterSchema.parse(match ? (parse(match[1] ?? "") ?? {}) : {});
  const instructions = text.slice(match?.[0].length ?? 0).trim();
  const summary = description ?? firstLine(instructions);
  if (!summary) throw new Error("A skill needs a description or instructions");
  return { description: oneLine(summary), instructions };
}

export function skillText({ description, instructions }: Skill): string {
  return `---\n${stringify({ description }, { lineWidth: 0 })}---\n\n${instructions.trim()}\n`;
}
