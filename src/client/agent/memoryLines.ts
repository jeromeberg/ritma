export type MemoryLine = { index: number; kind: "heading" | "entry"; prefix: string; text: string };

const SHAPE = /^(\s*(?:(?:[-*+]|\d+[.)]|#{1,6})\s+)?)(.*)$/;

export function parseMemory(memory: string): MemoryLine[] {
  return memory.split("\n").flatMap((line, index): MemoryLine[] => {
    if (!line.trim()) return [];
    const [, prefix = "", text = ""] = SHAPE.exec(line) ?? [];
    return [{ index, kind: prefix.includes("#") ? "heading" : "entry", prefix, text }];
  });
}

export function replaceLine(memory: string, { index, prefix }: MemoryLine, text: string): string {
  return memory
    .split("\n")
    .with(index, `${prefix}${text.replace(/\s*\n\s*/g, " ").trim()}`)
    .join("\n");
}

export const removeLine = (memory: string, { index }: MemoryLine): string =>
  memory.split("\n").toSpliced(index, 1).join("\n");
