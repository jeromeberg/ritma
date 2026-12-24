import type { Readable } from "node:stream";

const MAX_LINE_CHARACTERS = 5_000_000;

export function readLines(source: Readable, onLine: (line: string) => void, onTooLong: () => void) {
  let rest = "";
  source.setEncoding("utf8").on("data", (text: string) => {
    const lines = (rest + text).split("\n");
    rest = lines.pop()!;
    lines.forEach(onLine);
    if (rest.length <= MAX_LINE_CHARACTERS) return;
    rest = "";
    onTooLong();
  });
}
