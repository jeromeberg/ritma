import { type UserModel, UserModel as Workbook } from "@ironcalc/nodejs";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { count, say } from "../../common/server/results.ts";
import type { SpreadsheetEntry } from "../shared/protocol.ts";
import { MAX_CELLS_READ, MAX_CELLS_WRITTEN } from "../shared/limits.ts";
import {
  type CellChange,
  type CellValue,
  findWorksheet,
  formulaResults,
  isErrorValue,
  parseCell,
  parseRange,
  rangeName,
  rowsAt,
  usedRange,
  withLocale,
  worksheetName,
  writeCells,
} from "./cells.ts";
import { exportFile, importFile } from "./files.ts";
import { checkName, type Library } from "./library.ts";
import { readRange } from "./readRange.ts";
import type { Workbooks } from "./workbooks.ts";

const MAX_RESULTS_SHOWN = 20;
const DEFAULT_REGION = { locale: "en", timeZone: "UTC" };

const cellValue = z.union([z.string(), z.number(), z.boolean(), z.null()]);
const spreadsheet = z.string().describe("Name or id of the spreadsheet");
const worksheet = z.string().optional().describe("Name of the worksheet. Default: the first one");
const rows = z
  .array(z.array(cellValue))
  .min(1)
  .describe('Rows of cells, for example [["2026-01-05", "Hosting", 12.5], ["Total", null, "=SUM(C1:C1)"]]');
const receivedFile = z.object({ name: z.string(), data: z.string() });
const filePath = z.any().meta({ type: "string", description: "Path of an .xlsx or .csv file in your workspace" });

const describeEntry = ({ id, name, updatedAt }: SpreadsheetEntry) =>
  `- ${name} (id ${id}, changed ${new Date(updatedAt).toISOString().slice(0, 16).replace("T", " ")} UTC)`;

function describeWorksheets(model: UserModel): string {
  return model
    .getWorksheetsProperties()
    .map(({ name, state }, index) => {
      const used = usedRange(model, index);
      return `- ${name}: ${used ? `used range ${rangeName(used)}` : "empty"}${state === "visible" ? "" : ", hidden"}`;
    })
    .join("\n");
}

function describeFormulas(model: UserModel, index: number, changes: CellChange[]): string {
  const results = formulaResults(model, index, changes);
  const errors = results.filter(({ result }) => isErrorValue(result));
  const shown = (errors.length > 0 ? errors : results)
    .slice(0, MAX_RESULTS_SHOWN)
    .map(({ cell, result }) => `${cell} = ${result}`);
  if (shown.length === 0) return "";
  return `\n${errors.length > 0 ? `Errors in ${count(errors.length, "formula")}` : "Results"}: ${shown.join(", ")}`;
}

function writeAsEnglish(model: UserModel, index: number, changes: CellChange[]): void {
  withLocale(model, "en", () => writeCells(model, index, changes));
}

function startAfterLastRow(model: UserModel, index: number): number {
  return (usedRange(model, index)?.to.row ?? 0) + 1;
}

function appendRows(model: UserModel, index: number, header: string[] | undefined, added: CellValue[][]): CellChange[] {
  const start = startAfterLastRow(model, index);
  const lines = header && start === 1 ? [header, ...added] : added;
  const changes = rowsAt({ row: start, column: 1 }, lines);
  writeAsEnglish(model, index, changes);
  return changes;
}

function collectChanges(
  start: string | undefined,
  block: CellValue[][] | undefined,
  cells: Record<string, CellValue> | undefined,
): CellChange[] {
  const fromBlock = block ? rowsAt(parseCell(start ?? "A1"), block) : [];
  const fromCells = Object.entries(cells ?? {}).map(([reference, value]) => ({ ...parseCell(reference), value }));
  if (fromBlock.length + fromCells.length === 0)
    throw new Error("Give the cells to change: either rows with a start cell, or cells.");
  return [...fromBlock, ...fromCells];
}

function newWorkbook(worksheetTitle: string | undefined, content: CellValue[][] | undefined): UserModel {
  const model = new Workbook("New", DEFAULT_REGION.locale, DEFAULT_REGION.timeZone, "en");
  if (worksheetTitle) model.renameSheet(0, worksheetTitle);
  if (content) writeCells(model, 0, rowsAt({ row: 1, column: 1 }, content));
  model.evaluate();
  return model;
}

export function registerAgentTools(server: McpServer, library: Library, workbooks: Workbooks): void {
  server.registerTool(
    "list_spreadsheets",
    {
      title: "List spreadsheets",
      description: "Lists all spreadsheets. With a spreadsheet, lists its worksheets and their used ranges.",
      inputSchema: { spreadsheet: spreadsheet.optional() },
      annotations: { readOnlyHint: true },
    },
    ({ spreadsheet }) => {
      const entries = library.list();
      if (!spreadsheet)
        return {
          ...say(entries.length > 0 ? entries.map(describeEntry).join("\n") : "There are no spreadsheets yet."),
          structuredContent: { spreadsheets: entries },
        };
      const { id, name } = library.find(spreadsheet);
      return say(`Worksheets of ${name}:\n${workbooks.read(id, describeWorksheets)}`);
    },
  );

  server.registerTool(
    "create_spreadsheet",
    {
      title: "Create a spreadsheet",
      description:
        "Creates a spreadsheet, optionally with its first rows. Fails if the name is taken. Strings that start with = are formulas.",
      inputSchema: {
        name: z.string().describe("Name, which must not be in use"),
        worksheet: z.string().optional().describe("Name of its first worksheet. Default: Sheet1"),
        rows: rows.optional(),
      },
    },
    ({ name, worksheet, rows }) => {
      const wanted = checkName(name);
      if (library.isTaken(wanted))
        throw new Error(`There is already a spreadsheet named "${wanted}". Use it, or choose another name.`);
      const entry = workbooks.create(wanted, newWorkbook(worksheet, rows));
      const results = workbooks.read(entry.id, (model) =>
        describeFormulas(model, 0, rowsAt({ row: 1, column: 1 }, rows ?? [])),
      );
      return say(`Created "${entry.name}" (id ${entry.id}).${results}`);
    },
  );

  server.registerTool(
    "read_range",
    {
      title: "Read cells",
      description: `Reads cells as tab-separated rows with row numbers and column letters. Without a range, reads all used cells. At most ${MAX_CELLS_READ} cells a call; the answer says where to go on.`,
      inputSchema: {
        spreadsheet,
        worksheet,
        range: z.string().optional().describe("Range in A1 notation, for example A1:D50"),
        formulas: z
          .boolean()
          .optional()
          .describe("Show what was typed, such as formulas and unformatted numbers, instead of only the results"),
      },
      annotations: { readOnlyHint: true },
    },
    ({ spreadsheet, worksheet, range, formulas }) => {
      const { id, name } = library.find(spreadsheet);
      return workbooks.read(id, (model) => {
        const index = findWorksheet(model, worksheet);
        const { text, next } = readRange(model, index, range ? parseRange(range) : null, formulas ?? false);
        model.flushSendQueue();
        return say(
          `${name} / ${worksheetName(model, index)}\n${text}${next ? `\nThere is more. Read ${next} next.` : ""}`,
        );
      });
    },
  );

  server.registerTool(
    "set_cells",
    {
      title: "Change cells",
      description: `Writes values or formulas into cells, replacing what is there. Give a block with start and rows, or single cells with cells, or both. null empties a cell. Formulas start with =, use English function names, commas between arguments and a point for decimals. Dates as 2026-01-31. A leading apostrophe keeps text as text. At most ${MAX_CELLS_WRITTEN} cells a call. If one cell is invalid, nothing changes.`,
      inputSchema: {
        spreadsheet,
        worksheet,
        start: z.string().optional().describe("Top left cell of rows. Default: A1"),
        rows: rows.optional(),
        cells: z
          .record(z.string(), cellValue)
          .optional()
          .describe('Single cells, for example {"B2": 120, "B9": "=SUM(B2:B8)"}'),
      },
      annotations: { idempotentHint: true },
    },
    ({ spreadsheet, worksheet, start, rows, cells }) => {
      const { id, name } = library.find(spreadsheet);
      const changes = collectChanges(start, rows, cells);
      const index = workbooks.change(id, (model) => {
        const found = findWorksheet(model, worksheet);
        writeAsEnglish(model, found, changes);
        return found;
      });
      return workbooks.read(id, (model) =>
        say(
          `Changed ${count(changes.length, "cell")} in ${name} / ${worksheetName(model, index)}.${describeFormulas(model, index, changes)}`,
        ),
      );
    },
  );

  server.registerTool(
    "append_rows",
    {
      title: "Add rows",
      description:
        "Adds rows after the last used row. Best for logs: no need to read first, and rows of several agents never overwrite each other. Same values as in set_cells.",
      inputSchema: {
        spreadsheet,
        worksheet,
        rows,
        header: z.array(z.string()).optional().describe("Column titles, written first if the worksheet is still empty"),
      },
      annotations: { destructiveHint: false },
    },
    ({ spreadsheet, worksheet, rows, header }) => {
      const { id, name } = library.find(spreadsheet);
      const { index, changes } = workbooks.change(id, (model) => {
        const found = findWorksheet(model, worksheet);
        return { index: found, changes: appendRows(model, found, header, rows) };
      });
      const last = changes.at(-1)?.row ?? 0;
      return workbooks.read(id, (model) =>
        say(
          `Added ${count(rows.length, "row")} to ${name} / ${worksheetName(model, index)}, up to row ${last}.${describeFormulas(model, index, changes)}`,
        ),
      );
    },
  );

  server.registerTool(
    "add_worksheet",
    {
      title: "Add a worksheet",
      description: "Adds an empty worksheet at the end of a spreadsheet.",
      inputSchema: { spreadsheet, name: z.string().describe("Name of the new worksheet, at most 31 characters") },
      annotations: { destructiveHint: false },
    },
    ({ spreadsheet, name }) => {
      const entry = library.find(spreadsheet);
      workbooks.change(entry.id, (model) => {
        model.newSheet();
        model.renameSheet(model.getWorksheetsProperties().length - 1, name);
      });
      return say(`Added the worksheet "${name}" to ${entry.name}.`);
    },
  );

  server.registerTool(
    "rename_worksheet",
    {
      title: "Rename a worksheet",
      description: "Renames a worksheet. Formulas that use it are updated.",
      inputSchema: {
        spreadsheet,
        worksheet: z.string().describe("Its current name"),
        name: z.string().describe("Its new name, at most 31 characters"),
      },
    },
    ({ spreadsheet, worksheet, name }) => {
      const entry = library.find(spreadsheet);
      workbooks.change(entry.id, (model) => model.renameSheet(findWorksheet(model, worksheet), name));
      return say(`Renamed "${worksheet}" to "${name}" in ${entry.name}.`);
    },
  );

  server.registerTool(
    "import_spreadsheet",
    {
      title: "Import a file",
      description: "Creates a spreadsheet from an .xlsx or .csv file of at most 10 MB in your workspace.",
      inputSchema: {
        file: filePath,
        name: z.string().optional().describe("Name of the spreadsheet. Default: the file name"),
      },
      annotations: { destructiveHint: false },
      _meta: { "ritma/files": ["file"] },
    },
    ({ file, name }) => {
      const entry = importFile(library, workbooks, receivedFile.parse(file), DEFAULT_REGION, name);
      return say(
        `Imported as "${entry.name}" (id ${entry.id}). Worksheets:\n${workbooks.read(entry.id, describeWorksheets)}`,
      );
    },
  );

  server.registerTool(
    "export_spreadsheet",
    {
      title: "Export to a file",
      description:
        "Saves a spreadsheet as a file in your workspace: the whole spreadsheet as xlsx, or the shown values of one worksheet as csv.",
      inputSchema: {
        spreadsheet,
        format: z.enum(["xlsx", "csv"]),
        worksheet: z.string().optional().describe("Worksheet for csv. Default: the first one"),
      },
      annotations: { readOnlyHint: true },
    },
    ({ spreadsheet, format, worksheet }) => {
      const { id } = library.find(spreadsheet);
      const index = format === "csv" ? workbooks.read(id, (model) => findWorksheet(model, worksheet)) : 0;
      const { name, mimeType, bytes } = exportFile(library, workbooks, id, format, index);
      const resource = {
        uri: `spreadsheet:///${encodeURIComponent(name)}`,
        mimeType,
        blob: Buffer.from(bytes).toString("base64"),
      };
      return {
        content: [
          { type: "text", text: `Exported ${name}.` },
          { type: "resource", resource },
        ],
      };
    },
  );
}
