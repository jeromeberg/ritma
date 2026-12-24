import { columnNameFromNumber, columnNumberFromName, type UserModel } from "@ironcalc/nodejs";
import { MAX_CELL_TEXT, MAX_CELLS_WRITTEN, MAX_COLUMN, MAX_ROW } from "../shared/limits.ts";

export type CellValue = string | number | boolean | null;
export type Cell = { row: number; column: number };
export type Range = { from: Cell; to: Cell };
export type CellChange = Cell & { value: CellValue };

const REFERENCE = /^\$?([A-Za-z]{1,3})\$?([1-9][0-9]{0,6})$/;
const NUMBER_THAT_IS_A_CODE = /^(0\d+|\+?\d{16,})$/;
const ERROR_VALUE = /^#[A-Z/0]+[!?A]?$/;

export const cellName = ({ row, column }: Cell) => `${columnNameFromNumber(column)}${row}`;
export const rangeName = ({ from, to }: Range) => `${cellName(from)}:${cellName(to)}`;

export function parseCell(text: string): Cell {
  const [, letters, digits] = REFERENCE.exec(text.trim()) ?? [];
  if (!letters || !digits) throw new Error(`"${text}" is not a cell. Use a form such as B12.`);
  const name = letters.toUpperCase();
  const isPastLastColumn = name.length === 3 && name > "XFD";
  if (Number(digits) > MAX_ROW || isPastLastColumn)
    throw new Error(`"${text}" is outside the worksheet, which ends at XFD1048576.`);
  return { row: Number(digits), column: columnNumberFromName(name) };
}

export function parseRange(text: string): Range {
  const [first = "", second = first, ...rest] = text.split(":");
  if (rest.length > 0) throw new Error(`"${text}" is not a range. Use a form such as A1:C20.`);
  const [one, other] = [parseCell(first), parseCell(second)];
  return {
    from: { row: Math.min(one.row, other.row), column: Math.min(one.column, other.column) },
    to: { row: Math.max(one.row, other.row), column: Math.max(one.column, other.column) },
  };
}

export function findWorksheet(model: UserModel, name: string | undefined): number {
  const names = model.getWorksheetsProperties().map((worksheet) => worksheet.name);
  if (name === undefined) return 0;
  const index = names.findIndex((candidate) => candidate.toLowerCase() === name.trim().toLowerCase());
  if (index < 0) throw new Error(`There is no worksheet "${name}". Worksheets: ${names.join(", ")}.`);
  return index;
}

export function worksheetName(model: UserModel, worksheet: number): string {
  return model.getWorksheetsProperties()[worksheet]?.name ?? "";
}

const isEmptyRow = (model: UserModel, worksheet: number, row: number) =>
  model.getFirstNonEmptyInRowAfterColumn(worksheet, row, 0) === null;

export function usedRange(model: UserModel, worksheet: number): Range | null {
  const [firstRow, lastRow, firstColumn, lastColumn] = model.getSheetDimensions(worksheet);
  let last = lastRow;
  while (last >= firstRow && isEmptyRow(model, worksheet, last)) last -= 1;
  if (last < firstRow) return null;
  return { from: { row: firstRow, column: firstColumn }, to: { row: last, column: lastColumn } };
}

export function toInput(value: CellValue): string {
  if (value === null) return "";
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (typeof value === "number") return String(value);
  if (value.length > MAX_CELL_TEXT) throw new Error(`A cell can hold at most ${MAX_CELL_TEXT} characters.`);
  return NUMBER_THAT_IS_A_CODE.test(value) ? `'${value}` : value;
}

export function rowsAt(start: Cell, rows: CellValue[][]): CellChange[] {
  return rows.flatMap((cells, down) =>
    cells.map((value, right) => ({ row: start.row + down, column: start.column + right, value })),
  );
}

function checkChanges(changes: CellChange[]): void {
  if (changes.length > MAX_CELLS_WRITTEN)
    throw new Error(
      `At most ${MAX_CELLS_WRITTEN} cells can be written in one call. Split the data over several calls.`,
    );
  const outside = changes.find(({ row, column }) => row > MAX_ROW || column > MAX_COLUMN);
  if (outside) throw new Error("The data does not fit in the worksheet, which ends at XFD1048576.");
}

export function withLocale<Result>(model: UserModel, locale: string, work: () => Result): Result {
  const original = model.getLocale();
  if (original === locale) return work();
  model.setLocale(locale);
  try {
    return work();
  } finally {
    model.setLocale(original);
  }
}

export function writeCells(model: UserModel, worksheet: number, changes: CellChange[]): void {
  checkChanges(changes);
  for (const { row, column, value } of changes) {
    const input = toInput(value);
    if (input === "") model.rangeClearContents(worksheet, row, column, row, column);
    else model.setUserInput(worksheet, row, column, input);
  }
}

export function formulaResults(
  model: UserModel,
  worksheet: number,
  changes: CellChange[],
): { cell: string; result: string }[] {
  return changes
    .filter(({ value }) => typeof value === "string" && value.startsWith("="))
    .map((change) => ({
      cell: cellName(change),
      result: model.getFormattedCellValue(worksheet, change.row, change.column),
    }));
}

export const isErrorValue = (text: string) => ERROR_VALUE.test(text);
