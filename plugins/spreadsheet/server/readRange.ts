import { columnNameFromNumber, type UserModel } from "@ironcalc/nodejs";
import { type Cell, cellName, type Range, rangeName, usedRange, withLocale } from "./cells.ts";
import { MAX_CELLS_READ, MAX_CHARACTERS_READ } from "../shared/limits.ts";

export type Reading = { text: string; next: string | null };

const span = (from: number, to: number) =>
  Array.from({ length: Math.max(0, to - from + 1) }, (_, offset) => from + offset);
const onOneLine = (text: string) =>
  text.replaceAll("\\", "\\\\").replaceAll("\t", "\\t").replaceAll("\r", "\\r").replaceAll("\n", "\\n");

function clip(range: Range, used: Range): Range {
  return {
    from: range.from,
    to: { row: Math.min(range.to.row, used.to.row), column: Math.min(range.to.column, used.to.column) },
  };
}

function describeCell(model: UserModel, worksheet: number, { row, column }: Cell, withFormulas: boolean): string {
  const shown = model.getFormattedCellValue(worksheet, row, column);
  if (!withFormulas) return onOneLine(shown);
  const content = model.getCellContent(worksheet, row, column);
  return onOneLine(content.startsWith("=") ? `${content} -> ${shown}` : content);
}

function readRows(model: UserModel, worksheet: number, { from, to }: Range, withFormulas: boolean): Reading {
  const columns = span(from.column, to.column);
  const lines = [["", ...columns.map((column) => columnNameFromNumber(column))].join("\t")];
  let size = 0;
  let cells = 0;
  for (const row of span(from.row, to.row)) {
    const line = [
      String(row),
      ...columns.map((column) => describeCell(model, worksheet, { row, column }, withFormulas)),
    ].join("\t");
    size += line.length;
    cells += columns.length;
    const isFull = size > MAX_CHARACTERS_READ || cells > MAX_CELLS_READ;
    if (isFull && row > from.row)
      return { text: lines.join("\n"), next: rangeName({ from: { row, column: from.column }, to }) };
    lines.push(line.length > MAX_CHARACTERS_READ ? `${line.slice(0, MAX_CHARACTERS_READ)} [cut]` : line);
  }
  return { text: lines.join("\n"), next: null };
}

export function readRange(model: UserModel, worksheet: number, wanted: Range | null, withFormulas: boolean): Reading {
  const used = usedRange(model, worksheet);
  if (!used) return { text: "This worksheet is empty.", next: null };
  const range = clip(wanted ?? used, used);
  if (range.to.row < range.from.row || range.to.column < range.from.column)
    return { text: `Nothing is there. The last used cell is ${cellName(used.to)}.`, next: null };
  return withLocale(model, "en", () => readRows(model, worksheet, range, withFormulas));
}
