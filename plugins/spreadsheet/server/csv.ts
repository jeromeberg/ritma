import type { UserModel } from "@ironcalc/nodejs";
import { type CellChange, rowsAt, toInput, usedRange, withLocale } from "./cells.ts";
import { MAX_CELLS_EXPORTED, MAX_COLUMN, MAX_ROW } from "../shared/limits.ts";

const DELIMITERS = [",", ";", "\t"];
const DECIMAL_COMMA = /^-?\d+,\d+$/;

function countOutsideQuotes(line: string, delimiter: string): number {
  return line.replace(/"[^"]*"/g, "").split(delimiter).length - 1;
}

function guessDelimiter(text: string): string {
  const firstLine = text.slice(0, 10_000).split(/\r?\n/, 1)[0] ?? "";
  const counts = DELIMITERS.map((delimiter) => ({ delimiter, count: countOutsideQuotes(firstLine, delimiter) }));
  return counts.reduce((best, candidate) => (candidate.count > best.count ? candidate : best)).delimiter;
}

function fieldPattern(delimiter: string): RegExp {
  return new RegExp(
    `(?:"((?:[^"]|"")*)"([^${delimiter}\\r\\n]*)|([^${delimiter}\\r\\n]*))(${delimiter}|\\r\\n|\\n|\\r|$)`,
    "y",
  );
}

export function parseCsv(text: string, delimiter = guessDelimiter(text)): string[][] {
  const pattern = fieldPattern(delimiter);
  const rows: string[][] = [[]];
  while (pattern.lastIndex < text.length) {
    const [, quoted, afterQuotes, plain, ending] = pattern.exec(text) ?? [];
    rows.at(-1)?.push(quoted === undefined ? (plain ?? "") : quoted.replaceAll('""', '"') + afterQuotes);
    if (pattern.lastIndex < text.length && ending !== delimiter) rows.push([]);
    if (pattern.lastIndex === text.length) {
      if (ending === delimiter) rows.at(-1)?.push("");
      break;
    }
  }
  return rows;
}

function decode(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

function writeImported(model: UserModel, cells: CellChange[]): void {
  for (const { row, column, value } of cells) if (value !== "") model.setUserInput(0, row, column, toInput(value));
}

export function importCsv(model: UserModel, bytes: Uint8Array): void {
  const text = decode(bytes);
  const delimiter = guessDelimiter(text);
  const rows = parseCsv(text, delimiter);
  const width = rows.reduce((widest, row) => Math.max(widest, row.length), 0);
  if (rows.length > MAX_ROW || width > MAX_COLUMN)
    throw new Error("This CSV file has more rows or columns than a worksheet can hold.");
  const usesDecimalComma = delimiter !== "," && rows.some((row) => row.some((field) => DECIMAL_COMMA.test(field)));
  withLocale(model, usesDecimalComma ? "fr" : "en", () => writeImported(model, rowsAt({ row: 1, column: 1 }, rows)));
}

const quoteField = (field: string) => (/[",\r\n]/.test(field) ? `"${field.replaceAll('"', '""')}"` : field);

export function exportCsv(model: UserModel, worksheet: number): string {
  const used = usedRange(model, worksheet);
  if (!used) return "";
  if (used.to.row * used.to.column > MAX_CELLS_EXPORTED)
    throw new Error("This worksheet is spread too widely for a CSV file. Export it as XLSX.");
  const lines: string[] = [];
  for (let row = 1; row <= used.to.row; row += 1) {
    const fields: string[] = [];
    for (let column = 1; column <= used.to.column; column += 1)
      fields.push(quoteField(model.getFormattedCellValue(worksheet, row, column)));
    lines.push(fields.join(","));
  }
  return `${lines.join("\r\n")}\r\n`;
}
