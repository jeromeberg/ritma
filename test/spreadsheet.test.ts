import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { after, before, test, type TestContext } from "node:test";
import { UserModel } from "@ironcalc/nodejs";
import initializeEngine, { Model } from "@ironcalc/wasm";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { parseCsv } from "../plugins/spreadsheet/server/csv.ts";
import type { ExportedFile, OpenedSpreadsheet, SpreadsheetEntry, Update } from "../plugins/spreadsheet/shared/protocol.ts";
import { fromBase64, toBase64 } from "../plugins/spreadsheet/view/base64.ts";
import { type Remote, Sync, type SyncState } from "../plugins/spreadsheet/view/sync.ts";
import { confinementFlags } from "../src/server/containers/flags.ts";
import { docker, quietly } from "./support/docker.ts";

type Result = { content: { type: string; text?: string; resource?: { uri: string; blob: string } }[]; structuredContent?: Record<string, unknown>; isError?: boolean };
type Running = { call: (name: string, input: object) => Promise<Result>; text: (name: string, input: object) => Promise<string>; screen: <Data>(name: string, input: object) => Promise<Data>; client: Client; close: () => Promise<void> };

const PLUGIN = resolve(import.meta.dirname, "../plugins/spreadsheet/dist");
const LIMITS = { memory: "1g", cpus: 2, processes: 256 };
const REGION = { locale: "en-US", timeZone: "Europe/Paris" };
const volumes = new Set<string>();

before(async () => {
  assert.ok(existsSync(PLUGIN), "Run `npm run build:plugins` first");
  await initializeEngine({ module_or_path: readFileSync(createRequire(import.meta.url).resolve("@ironcalc/wasm/wasm_bg.wasm")) });
});

after(() => volumes.forEach((volume) => quietly(() => docker("volume", "rm", "--force", volume))));

function newVolume(): string {
  const volume = `ritma-test-spreadsheet-${process.pid}-${volumes.size}`;
  volumes.add(volume);
  docker("run", "--rm", "--user", "0", "--network", "none", "--volume", `${volume}:/data`, "ritma-agent", "chown", "1000:1000", "/data");
  return volume;
}

function inVolume(volume: string, ...command: string[]): string {
  return docker("run", "--rm", "--network", "none", "--volume", `${volume}:/data`, "ritma-agent", ...command);
}

async function start(t: TestContext, volume = newVolume()): Promise<Running & { volume: string }> {
  const args = ["run", "--rm", "--interactive", ...confinementFlags("test", LIMITS, "none"), "--volume", `${volume}:/data`, "--volume", `${PLUGIN}:/plugin:ro`, "--workdir", "/plugin", "ritma-agent", "node", "server/index.mjs"];
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(new StdioClientTransport({ command: "docker", args, maxBufferSize: 20 * 1024 * 1024 }));
  const close = () => client.close();
  t.after(close);
  const call = async (name: string, input: object) => (await client.callTool({ name, arguments: { ...input } })) as Result;
  const succeed = async (name: string, input: object) => {
    const result = await call(name, input);
    assert.ok(!result.isError, `${name}: ${result.content[0]?.text}`);
    return result;
  };
  return {
    volume, client, call, close,
    text: async (name, input) => (await succeed(name, input)).content[0]?.text ?? "",
    screen: async <Data,>(name: string, input: object) => (await succeed(name, input)).structuredContent as Data,
  };
}

async function failure(running: Running, name: string, input: object): Promise<string> {
  const result = await running.call(name, input);
  assert.equal(result.isError, true, `${name} should fail`);
  return result.content[0]?.text ?? "";
}

test("agents create, fill, read and calculate", async (t) => {
  const { text } = await start(t);
  assert.match(await text("list_spreadsheets", {}), /no spreadsheets yet/);
  assert.match(await text("create_spreadsheet", { name: "Costs", rows: [["Month", "Cost"], ["October", 120.5], ["November", 95]] }), /Created "Costs" \(id [a-f0-9]{12}\)/);
  assert.match(await text("set_cells", { spreadsheet: "costs", cells: { A4: "Total", B4: "=SUM(B2:B3)" } }), /B4 = 215\.5/);
  assert.equal(await text("read_range", { spreadsheet: "Costs" }), "Costs / Sheet1\n\tA\tB\n1\tMonth\tCost\n2\tOctober\t120.5\n3\tNovember\t95\n4\tTotal\t215.5");
  assert.match(await text("read_range", { spreadsheet: "Costs", range: "B4", formulas: true }), /4\t=SUM\(B2:B3\) -> 215\.5/);
  assert.match(await text("set_cells", { spreadsheet: "Costs", cells: { C1: "=NOPE(1)", C2: "007", C3: null } }), /Errors in 1 formula: C1 = #NAME\?/);
  assert.match(await text("read_range", { spreadsheet: "Costs", range: "C2:C3" }), /2\t007\n3\t$/);
});

test("worksheets can be added, renamed and logged to", async (t) => {
  const { text } = await start(t);
  await text("create_spreadsheet", { name: "Log" });
  await text("add_worksheet", { spreadsheet: "Log", name: "Runs" });
  await text("append_rows", { spreadsheet: "Log", worksheet: "Runs", header: ["Date", "Note"], rows: [["2026-01-05", "first"]] });
  await text("append_rows", { spreadsheet: "Log", worksheet: "Runs", header: ["Date", "Note"], rows: [["2026-01-06", "second"]] });
  await text("rename_worksheet", { spreadsheet: "Log", worksheet: "Runs", name: "All runs" });
  assert.match(await text("list_spreadsheets", { spreadsheet: "Log" }), /- Sheet1: empty\n- All runs: used range A1:B3/);
  assert.match(await text("read_range", { spreadsheet: "Log", worksheet: "all runs" }), /1\tDate\tNote\n2\t2026-01-05\tfirst\n3\t2026-01-06\tsecond$/);
});

test("rows added at the same time never overwrite each other", async (t) => {
  const { text } = await start(t);
  await text("create_spreadsheet", { name: "Log" });
  await Promise.all(Array.from({ length: 40 }, (_, index) => text("append_rows", { spreadsheet: "Log", rows: [[`agent ${index}`, index]] })));
  const lines = (await text("read_range", { spreadsheet: "Log" })).split("\n").slice(2);
  assert.equal(lines.length, 40);
  assert.equal(new Set(lines.map((line) => line.split("\t")[1])).size, 40);
});

test("spreadsheets survive a killed server, and a damaged file does not stop the others", async (t) => {
  const first = await start(t);
  await first.text("create_spreadsheet", { name: "Good", rows: [["kept", 1]] });
  const damaged = (await first.text("create_spreadsheet", { name: "Bad", rows: [["lost?", 2]] })).match(/id ([a-f0-9]{12})/)?.[1];
  await new Promise((done) => setTimeout(done, 2_500));
  await first.text("append_rows", { spreadsheet: "Good", rows: [["last", 3]] });
  docker("kill", ...docker("ps", "--quiet", "--filter", `volume=${first.volume}`).split("\n"));
  inVolume(first.volume, "sh", "-c", `echo damaged > /data/${damaged}.ic && echo '{' > /data/index.json`);

  const second = await start(t, first.volume);
  assert.match(await second.text("read_range", { spreadsheet: "Good" }), /1\tkept\t1\n2\tlast\t3$/);
  assert.match(await failure(second, "read_range", { spreadsheet: damaged ?? "" }), /damaged and cannot be opened\. Its last XLSX copy can still be exported/);
  const exported = await second.call("export_spreadsheet", { spreadsheet: damaged, format: "xlsx" });
  assert.ok((exported.content[1]?.resource?.blob.length ?? 0) > 1_000);
  await new Promise((done) => setTimeout(done, 1_000));
  assert.match(inVolume(first.volume, "sh", "-c", "ls /data"), /\.xlsx/);
  assert.match(await second.text("read_range", { spreadsheet: "Good" }), /last/);
});

test("files are imported and exported", async (t) => {
  const { text, call } = await start(t);
  const file = (name: string, content: string | Uint8Array) => ({ name, data: Buffer.from(content).toString("base64") });
  await text("import_spreadsheet", { file: file("prices.csv", 'Name;Price;Code\r\n"Tea; green";3,5;007\r\nWater;1,25;12\r\n') });
  assert.match(await text("read_range", { spreadsheet: "prices" }), /2\tTea; green\t3\.5\t007\n3\tWater\t1\.25\t12$/);
  await text("set_cells", { spreadsheet: "prices", cells: { D2: "=B2*2" } });

  const xlsx = (await call("export_spreadsheet", { spreadsheet: "prices", format: "xlsx" })).content[1]?.resource;
  assert.equal(xlsx?.uri, "spreadsheet:///prices.xlsx");
  await text("import_spreadsheet", { file: { name: "prices.xlsx", data: xlsx?.blob } });
  assert.match(await text("read_range", { spreadsheet: "prices (2)", range: "D2", formulas: true }), /=B2\*2 -> 7/);

  const csv = (await call("export_spreadsheet", { spreadsheet: "prices", format: "csv" })).content[1]?.resource;
  assert.equal(Buffer.from(csv?.blob ?? "", "base64").toString(), "Name,Price,Code,\r\nTea; green,3.5,007,7\r\nWater,1.25,12,\r\n");
});

test("CSV fields may contain quotes, delimiters and line breaks", () => {
  assert.deepEqual(parseCsv('a,"b ""c"", d","e\nf"\n,2,\n'), [["a", 'b "c", d', "e\nf"], ["", "2", ""]]);
  assert.deepEqual(parseCsv(""), [[]]);
  assert.deepEqual(parseCsv('one\n"never closed'), [["one"], ['"never closed']]);
});

test("bad input is refused, says why and changes nothing", async (t) => {
  const running = await start(t);
  const { text } = running;
  await text("create_spreadsheet", { name: "Data", rows: [["untouched"]] });
  assert.match(await failure(running, "create_spreadsheet", { name: "data" }), /already a spreadsheet named/);
  assert.match(await failure(running, "read_range", { spreadsheet: "../../etc/passwd" }), /There is no spreadsheet/);
  assert.match(await failure(running, "read_range", { spreadsheet: "Data", range: "A1:B2:C3" }), /not a range/);
  assert.match(await failure(running, "read_range", { spreadsheet: "Data", worksheet: "Nope" }), /Worksheets: Sheet1/);
  assert.match(await failure(running, "set_cells", { spreadsheet: "Data", cells: { A1: "changed", ZZZ1: 1 } }), /outside the worksheet/);
  assert.match(await failure(running, "set_cells", { spreadsheet: "Data", cells: { A1: "changed", A2: "x".repeat(40_000) } }), /at most 32767 characters/);
  assert.match(await failure(running, "set_cells", { spreadsheet: "Data", start: "A1", rows: Array.from({ length: 201 }, () => Array(100).fill(1)) }), /At most 20000 cells/);
  assert.match(await failure(running, "add_worksheet", { spreadsheet: "Data", name: "a/b" }), /Invalid name/);
  assert.match(await failure(running, "import_spreadsheet", { file: "notes.txt" }), /./);
  assert.match(await failure(running, "import_spreadsheet", { file: { name: "x.xlsx", data: "bm90IGEgemlw" } }), /could not be read as XLSX/);
  assert.match(await failure(running, "import_spreadsheet", { file: { name: "x.pdf", data: "bm8=" } }), /Only \.xlsx and \.csv/);
  assert.match(await failure(running, "import_spreadsheet", { file: { name: "x.csv", data: "A".repeat(15_000_000) } }), /at most 10 MB/);
  assert.match(await failure(running, "screen_open", { id: "../index" }), /does not exist/);
  assert.equal(await text("read_range", { spreadsheet: "Data" }), "Data / Sheet1\n\tA\n1\tuntouched");
  assert.match(await text("list_spreadsheets", { spreadsheet: "Data" }), /- Sheet1: used range A1:A1$/);
});

test("long ranges are read in parts", async (t) => {
  const { text } = await start(t);
  await text("create_spreadsheet", { name: "Long", rows: Array.from({ length: 6_000 }, (_, index) => [index + 1]) });
  const first = (await text("read_range", { spreadsheet: "Long" })).slice(-60);
  const [, last, next] = /\n(\d+)\t\d+\nThere is more\. Read (A\d+:A6000) next\.$/.exec(first) ?? [];
  assert.equal(next, `A${Number(last) + 1}:A6000`);
  assert.match((await text("read_range", { spreadsheet: "Long", range: next })).slice(-20), /\n6000\t6000$/);
});

test("agents see only their tools, with honest hints", async (t) => {
  const { client } = await start(t);
  const { tools } = await client.listTools();
  const forAgents = tools.filter(({ _meta }) => !(_meta?.ui as { visibility?: string[] } | undefined)?.visibility);
  assert.deepEqual(forAgents.map(({ name }) => name).sort(), ["add_worksheet", "append_rows", "create_spreadsheet", "export_spreadsheet", "import_spreadsheet", "list_spreadsheets", "read_range", "rename_worksheet", "set_cells"]);
  assert.deepEqual(tools.filter(({ annotations }) => annotations?.readOnlyHint).map(({ name }) => name).sort(), ["export_spreadsheet", "list_spreadsheets", "read_range", "screen_export", "screen_open", "screen_pull"]);
  const importing = tools.find(({ name }) => name === "import_spreadsheet");
  assert.deepEqual(importing?._meta?.["ritma/files"], ["file"]);
  assert.equal((importing?.inputSchema.properties?.file as { type?: string }).type, "string");
  assert.deepEqual(importing?.inputSchema.required, ["file"]);
});

test("the screen renames, duplicates, deletes, imports and exports", async (t) => {
  const { screen, call } = await start(t);
  const { id } = await screen<SpreadsheetEntry>("screen_create", { name: "Untitled", ...REGION });
  assert.equal((await screen<SpreadsheetEntry>("screen_create", { name: "Untitled", ...REGION })).name, "Untitled (2)");
  assert.equal((await call("screen_rename", { id, name: "untitled (2)" })).isError, true);
  assert.equal((await screen<SpreadsheetEntry>("screen_rename", { id, name: " Trip " })).name, "Trip");
  assert.equal((await screen<SpreadsheetEntry>("screen_duplicate", { id })).name, "Trip (2)");
  assert.equal((await screen<ExportedFile>("screen_export", { id, format: "xlsx" })).name, "Trip.xlsx");
  assert.equal((await screen<SpreadsheetEntry>("screen_import", { name: "list.csv", data: Buffer.from("a,b").toString("base64"), ...REGION })).name, "list");
  await screen("screen_delete", { id });
  assert.equal((await screen<Update>("screen_pull", { id, revision: "x-0" })).isMissing, true);
  assert.equal((await screen<{ spreadsheets: SpreadsheetEntry[] }>("list_spreadsheets", {})).spreadsheets.length, 3);
});

type Screen = { sync: Sync<Model>; model: () => Model; states: SyncState[]; lost: () => number };

async function openScreen(running: Running, id: string, disturb: (work: () => Promise<Update>) => Promise<Update> = (work) => work()): Promise<Screen> {
  const opened = await running.screen<OpenedSpreadsheet>("screen_open", { id });
  let model = Model.fromBytes(fromBase64(opened.copy), "en");
  let lost = 0;
  const states: SyncState[] = [];
  const remote: Remote = {
    pull: (revision) => disturb(() => running.screen("screen_pull", { id, revision })),
    push: (push) => disturb(() => running.screen("screen_push", { id, ...push })),
  };
  const events = { onModel: (next: Model) => void (model = next), onState: (state: SyncState) => void states.push(state), onName: () => {}, onLostChange: () => void (lost += 1) };
  const sync = new Sync({ model, revision: opened.revision, remote, load: (copy) => Model.fromBytes(copy, "en"), events });
  return { sync, model: () => model, states, lost: () => lost };
}

function contentsOf(model: Pick<UserModel, "getWorksheetsProperties" | "getCellContent" | "getFormattedCellValue" | "getColumnWidth"> & { getCellStyle(sheet: number, row: number, column: number): unknown }): string {
  return JSON.stringify(model.getWorksheetsProperties().map(({ name }, sheet) => {
    const cells = Array.from({ length: 30 * 8 }, (_, index) => {
      const [row, column] = [Math.floor(index / 8) + 1, (index % 8) + 1];
      return [model.getCellContent(sheet, row, column), model.getFormattedCellValue(sheet, row, column), styleOf(model.getCellStyle(sheet, row, column))];
    });
    return { name, cells, width: model.getColumnWidth(sheet, 1) };
  }));
}

function styleOf(style: unknown): string {
  const { font } = ((style as { style?: unknown }).style ?? style) as { font: { b: boolean } };
  return font.b ? "bold" : "";
}

const pick = <Item,>(items: Item[]) => items[randomInt(items.length)] as Item;

function editRandomly(model: Model): void {
  const [row, column] = [randomInt(1, 12), randomInt(1, 6)];
  pick([
    () => model.setUserInput(0, row, column, String(randomInt(1_000))),
    () => model.setUserInput(0, row, column, `=SUM(A1:B${row})+C${randomInt(1, 12)}`),
    () => model.rangeClearContents(0, row, column, row + 1, column),
    () => model.updateRangeStyle({ sheet: 0, row, column, width: 2, height: 2 }, "font.b", pick(["true", "false"])),
    () => model.insertRows(0, row, 1),
    () => model.deleteRows(0, row, 1),
    () => model.setColumnsWidth(0, 1, 1, randomInt(60, 200)),
    () => model.canUndo() && model.undo(),
    () => model.canRedo() && model.redo(),
  ])();
}

const shortPause = (longest: number) => new Promise((done) => setTimeout(done, randomInt(longest)));

function slowUnreliableConnection(): (work: () => Promise<Update>) => Promise<Update> {
  let answers = 0;
  return async (work) => {
    await shortPause(6);
    const update = await work();
    await shortPause(6);
    answers += 1;
    if (answers % 11 === 0) throw new Error("connection lost");
    return update;
  };
}

async function openSharedSpreadsheet(t: TestContext) {
  const running = await start(t);
  const { id } = await running.screen<SpreadsheetEntry>("screen_create", { name: "Shared", ...REGION });
  const screens = await Promise.all([openScreen(running, id, slowUnreliableConnection()), openScreen(running, id, slowUnreliableConnection())]);
  const checkCopies = async () => {
    for (let attempt = 0; attempt < 6; attempt += 1) for (const { sync } of screens) await sync.fetchRemoteChanges();
    const server = UserModel.fromBytes(fromBase64((await running.screen<OpenedSpreadsheet>("screen_open", { id })).copy), "en");
    for (const { model, sync } of screens) {
      assert.ok(sync.isSaved);
      assert.equal(contentsOf(model()), contentsOf(server));
    }
    return server;
  };
  return { running, id, screens, checkCopies };
}

const synchronizeSomehow = ({ sync }: Screen) => void pick([() => sync.run(), () => sync.sendLocalChanges(), () => sync.fetchRemoteChanges()])();

test("the copies of two screens and the server converge after random simultaneous edits", async (t) => {
  const { running, id, screens, checkCopies } = await openSharedSpreadsheet(t);
  for (let phase = 0; phase < 20; phase += 1) {
    const active = pick([screens, screens.slice(0, 1), screens.slice(1)]);
    const isAgentActive = phase % 3 === 0;
    for (let round = 0; round < 10; round += 1) {
      active.forEach((screen) => editRandomly(screen.model()));
      if (isAgentActive) void running.text("append_rows", { spreadsheet: id, rows: [["agent", round]] });
      active.forEach(synchronizeSomehow);
      await shortPause(8);
    }
    await checkCopies();
  }
});

test("no edit is lost when two screens and an agent write to different cells", async (t) => {
  const { running, id, screens, checkCopies } = await openSharedSpreadsheet(t);
  for (let row = 1; row <= 60; row += 1) {
    screens.forEach((screen, index) => screen.model().setUserInput(0, row, index + 1, `${index}:${row}`));
    if (row % 3 === 0) void running.text("set_cells", { spreadsheet: id, cells: { [`C${row}`]: `agent:${row}` } });
    screens.forEach(synchronizeSomehow);
    await shortPause(8);
  }
  const server = await checkCopies();
  for (let row = 1; row <= 60; row += 1) {
    const expected = ["0", "1", ...(row % 3 === 0 ? ["agent"] : [])].map((writer) => `${writer}:${row}`);
    assert.deepEqual(expected.map((_, index) => server.getCellContent(0, row, index + 1)), expected);
  }
});

test("an edit made during a conflict is kept, and a repeated push counts once", async (t) => {
  const running = await start(t);
  const { id } = await running.screen<SpreadsheetEntry>("screen_create", { name: "Shared", ...REGION });
  const screen = await openScreen(running, id);
  await running.text("set_cells", { spreadsheet: id, cells: { A1: "agent", B1: "agent" } });
  screen.model().setUserInput(0, 1, 1, "you");
  const pushing = screen.sync.run();
  screen.model().setUserInput(0, 2, 1, "typed meanwhile");
  await pushing;
  assert.match(await running.text("read_range", { spreadsheet: id }), /1\tyou\tagent\n2\ttyped meanwhile\t$/);
  assert.deepEqual([screen.model().getCellContent(0, 1, 2), screen.lost()], ["agent", 0]);

  await running.text("set_cells", { spreadsheet: id, cells: { A1: "agent again" } });
  const pulling = screen.sync.fetchRemoteChanges();
  screen.model().setUserInput(0, 1, 1, "typed during a pull");
  await pulling;
  assert.equal(screen.model().getCellContent(0, 1, 1), "typed during a pull");
  assert.match(await running.text("read_range", { spreadsheet: id }), /1\ttyped during a pull\tagent/);

  const { revision } = await running.screen<OpenedSpreadsheet>("screen_open", { id });
  const other = new UserModel("Other", "en", "UTC", "en");
  other.insertRows(0, 1, 1);
  const push = { id, revision, change: toBase64(other.flushSendQueue()), changeId: "the-same-push" };
  await running.screen("screen_push", push);
  await running.screen("screen_push", push);
  assert.match(await running.text("list_spreadsheets", { spreadsheet: id }), /A2:B3/);
  assert.equal((await running.screen<Update>("screen_push", { ...push, change: "anVuaw==", changeId: "damaged-push" })).wasRejected, true);
});

test("a change that is too large is given up, and later changes are saved", async (t) => {
  const running = await start(t);
  const { id } = await running.screen<SpreadsheetEntry>("screen_create", { name: "Large", ...REGION });
  const screen = await openScreen(running, id);
  const fill = (first: number, last: number) => {
    for (let row = first; row <= last; row += 1) screen.model().setUserInput(0, row, 1, `${row}`.padEnd(32_000, "x"));
  };
  fill(1, 200);
  await screen.sync.run();
  assert.equal(screen.lost(), 0);
  for (const [last, note] of [[400, "after the server refused"], [600, "after the screen refused"]] as const) {
    fill(201, last);
    await screen.sync.run();
    screen.model().setUserInput(0, 1, 2, note);
    await screen.sync.run();
    assert.deepEqual(screen.states.at(-1), { kind: "saved" });
    assert.match(await running.text("read_range", { spreadsheet: id }), new RegExp(note));
  }
  assert.equal(screen.lost(), 2);
  assert.deepEqual([screen.model().getCellContent(0, 200, 1).length, screen.model().getCellContent(0, 201, 1)], [32_000, ""]);
});

test("agents write numbers and formulas the same way in every locale", async (t) => {
  const { screen, text } = await start(t);
  const { id } = await screen<SpreadsheetEntry>("screen_create", { name: "Budget", locale: "fr-FR", timeZone: "Europe/Paris" });
  await text("set_cells", { spreadsheet: id, cells: { A1: 1.5, A2: "=SUM(A1,2)" } });
  assert.match(await text("read_range", { spreadsheet: id, formulas: true }), /1\t1\.5\n2\t=SUM\(A1,2\) -> 3\.5$/);
  const model = Model.fromBytes(fromBase64((await screen<OpenedSpreadsheet>("screen_open", { id })).copy), "en");
  assert.deepEqual([model.getLocale(), model.getFormattedCellValue(0, 2, 1), model.getCellContent(0, 2, 1)], ["fr", "3,5", "=SUM(A1;2)"]);
});
