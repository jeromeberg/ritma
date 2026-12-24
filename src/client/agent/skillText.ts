import { parseDocument } from "yaml";

const FRONTMATTER = /^---[ \t]*\r?\n([\s\S]*?)(?:\r?\n)?---[ \t]*(?:\r?\n|$)/;

export const NEW_SKILL = "---\ndescription: \"\"\n---\n\n";

type SkillParts = { frontmatter: string; body: string };

function split(text: string): SkillParts {
  const match = FRONTMATTER.exec(text);
  return { frontmatter: match?.[1] ?? "", body: (match ? text.slice(match[0].length) : text).replace(/^\r?\n/, "") };
}

export function readSkill(text: string): { description: string; instructions: string; isReadable: boolean } {
  const { frontmatter, body } = split(text);
  const document = parseDocument(frontmatter);
  const values: unknown = document.errors.length > 0 ? undefined : document.toJS();
  const isReadable = values === null || (typeof values === "object" && !Array.isArray(values));
  const description = isReadable ? (values as { description?: unknown } | null)?.description : "";
  return { description: typeof description === "string" ? description : "", instructions: body, isReadable };
}

export function withDescription(text: string, description: string): string {
  const { frontmatter, body } = split(text);
  const document = parseDocument(frontmatter);
  document.set("description", description);
  return `---\n${document.toString({ lineWidth: 0 })}---\n\n${body}`;
}

export function withInstructions(text: string, instructions: string): string {
  const { body } = split(text);
  const start = text.slice(0, text.length - body.length);
  return `${start}${start && !start.endsWith("\n") ? "\n" : ""}${instructions}`;
}
