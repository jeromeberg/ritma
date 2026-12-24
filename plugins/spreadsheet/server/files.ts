import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { UserModel } from "@ironcalc/nodejs";
import type { FileFormat, SpreadsheetEntry } from "../shared/protocol.ts";
import { calculateOnce } from "../shared/changes.ts";
import { worksheetName } from "./cells.ts";
import { exportCsv, importCsv } from "./csv.ts";
import type { Library } from "./library.ts";
import { MAX_FILE_BYTES, MEGABYTE } from "../shared/limits.ts";
import type { Workbooks } from "./workbooks.ts";

export type ReceivedFile = { name: string; data: string };
export type Region = { locale: string; timeZone: string };
export type WrittenFile = { name: string; mimeType: string; bytes: Uint8Array };

const MIME_TYPES: Record<FileFormat, string> = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv",
};
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

function checkSize(bytes: number): void {
  if (bytes > MAX_FILE_BYTES) throw new Error(`A file can have at most ${MAX_FILE_BYTES / MEGABYTE} MB.`);
}

export function decodeFile(data: string): Uint8Array {
  checkSize(Math.floor((data.length * 3) / 4) - 2);
  if (!BASE64.test(data)) throw new Error("The content of the file did not arrive correctly.");
  return Buffer.from(data, "base64");
}

function openXlsx(bytes: Uint8Array, { locale, timeZone }: Region): UserModel {
  const folder = mkdtempSync(join(tmpdir(), "import-"));
  try {
    const path = join(folder, "file.xlsx");
    writeFileSync(path, bytes);
    return UserModel.fromXlsx(path, locale, timeZone, "en");
  } catch (error) {
    throw new Error(`This file could not be read as XLSX: ${error instanceof Error ? error.message : error}`);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

function openCsv(bytes: Uint8Array, { locale, timeZone }: Region): UserModel {
  const model = new UserModel("Import", locale, timeZone, "en");
  calculateOnce(model, () => importCsv(model, bytes));
  return model;
}

const READERS: Record<string, (bytes: Uint8Array, region: Region) => UserModel> = { xlsx: openXlsx, csv: openCsv };

export function importFile(
  library: Library,
  workbooks: Workbooks,
  file: ReceivedFile,
  region: Region,
  wantedName?: string,
): SpreadsheetEntry {
  const fileName = file.name.split(/[\\/]/).at(-1) ?? "";
  const [, base = "", extension = ""] = /^(.*)\.([^.]+)$/.exec(fileName) ?? [];
  const reader = READERS[extension.toLowerCase()];
  if (!reader) throw new Error("Only .xlsx and .csv files can be imported.");
  const name = library.freeName(wantedName ?? (base.trim() || "Imported"));
  return workbooks.create(name, reader(decodeFile(file.data), region));
}

const safeFileName = (name: string) =>
  name
    .replace(/[^\p{L}\p{N} ()._-]+/gu, "-")
    .replace(/^[.\s-]+/, "")
    .trim() || "spreadsheet";

function exportWorksheet(workbooks: Workbooks, id: string, name: string, worksheet: number): WrittenFile {
  return workbooks.read(id, (model) => {
    const worksheets = model.getWorksheetsProperties().length;
    if (worksheet < 0 || worksheet >= worksheets) throw new Error("This worksheet does not exist.");
    const label = worksheets > 1 ? `${name} - ${worksheetName(model, worksheet)}` : name;
    return {
      name: `${safeFileName(label)}.csv`,
      mimeType: MIME_TYPES.csv,
      bytes: Buffer.from(exportCsv(model, worksheet)),
    };
  });
}

export function exportFile(
  library: Library,
  workbooks: Workbooks,
  id: string,
  format: FileFormat,
  worksheet: number,
): WrittenFile {
  const { name } = library.entry(id);
  const file =
    format === "csv"
      ? exportWorksheet(workbooks, id, name, worksheet)
      : { name: `${safeFileName(name)}.xlsx`, mimeType: MIME_TYPES.xlsx, bytes: workbooks.xlsx(id) };
  checkSize(file.bytes.length);
  return file;
}
