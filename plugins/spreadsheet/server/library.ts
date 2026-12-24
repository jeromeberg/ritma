import { randomUUID } from "node:crypto";
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeSync } from "node:fs";
import { join } from "node:path";
import { UserModel } from "@ironcalc/nodejs";
import type { SpreadsheetEntry } from "../shared/protocol.ts";
import { MAX_NAME_LENGTH, MAX_REMEMBERED_PUSHES, MAX_SPREADSHEETS } from "../shared/limits.ts";

type StoredEntry = Omit<SpreadsheetEntry, "id"> & { pushes: string[] };

const ID = /^[a-f0-9]{12}$/;
const WORKBOOK_FILE = /^([a-f0-9]{12})\.ic$/;

export class MissingSpreadsheet extends Error {}

export function checkName(name: string): string {
  const clean = name.replace(/[\p{Cc}\s]+/gu, " ").trim();
  if (clean === "") throw new Error("The name of a spreadsheet cannot be empty.");
  if (clean.length > MAX_NAME_LENGTH) throw new Error(`The name of a spreadsheet can have at most ${MAX_NAME_LENGTH} characters.`);
  return clean;
}

function writeAtomically(path: string, bytes: Uint8Array | string): void {
  const temporary = `${path}.new`;
  const file = openSync(temporary, "w", 0o600);
  try {
    const buffer = Buffer.from(bytes);
    for (let written = 0; written < buffer.length; ) written += writeSync(file, buffer, written);
    fsyncSync(file);
  } finally {
    closeSync(file);
  }
  renameSync(temporary, path);
}

function isStoredEntry(value: unknown): value is StoredEntry {
  const entry = value as Partial<StoredEntry> | null;
  return typeof entry?.name === "string" && typeof entry.createdAt === "number" && typeof entry.updatedAt === "number" && Array.isArray(entry.pushes);
}

export class Library {
  readonly #folder: string;
  readonly #entries: Map<string, StoredEntry>;

  constructor(folder: string) {
    mkdirSync(folder, { recursive: true });
    this.#folder = folder;
    this.#entries = this.#readIndex();
    this.#addUnlisted();
    this.#removeListedWithoutFile();
  }

  list(): SpreadsheetEntry[] {
    return [...this.#entries.keys()].map((id) => this.entry(id)).sort((one, other) => other.updatedAt - one.updatedAt);
  }

  entry(id: string): SpreadsheetEntry {
    const { name, createdAt, updatedAt } = this.#stored(id);
    return { id, name, createdAt, updatedAt };
  }

  find(idOrName: string): SpreadsheetEntry {
    if (this.#entries.has(idOrName)) return this.entry(idOrName);
    const match = this.#withName(idOrName.trim());
    if (!match) throw new MissingSpreadsheet(`There is no spreadsheet "${idOrName}". Use list_spreadsheets to see them.`);
    return match;
  }

  isTaken(name: string): boolean {
    return this.#withName(name) !== undefined;
  }

  freeName(wanted: string): string {
    const name = checkName(wanted.slice(0, MAX_NAME_LENGTH));
    for (let number = 2, candidate = name; ; number += 1) {
      if (!this.isTaken(candidate)) return candidate;
      candidate = `${name.slice(0, MAX_NAME_LENGTH - 7)} (${number})`;
    }
  }

  add(name: string, bytes: Uint8Array): SpreadsheetEntry {
    if (this.#entries.size >= MAX_SPREADSHEETS) throw new Error(`There can be at most ${MAX_SPREADSHEETS} spreadsheets. Delete some first.`);
    const id = randomUUID().replaceAll("-", "").slice(0, 12);
    writeAtomically(this.#workbookPath(id), bytes);
    this.#entries.set(id, { name, createdAt: Date.now(), updatedAt: Date.now(), pushes: [] });
    this.#writeIndex();
    return this.entry(id);
  }

  load(id: string): Uint8Array {
    this.#stored(id);
    return readFileSync(this.#workbookPath(id));
  }

  save(id: string, bytes: Uint8Array, push?: string): void {
    const entry = this.#stored(id);
    writeAtomically(this.#workbookPath(id), bytes);
    entry.updatedAt = Date.now();
    if (push) entry.pushes = [...entry.pushes, push].slice(-MAX_REMEMBERED_PUSHES);
    this.#writeIndex();
  }

  hasPush(id: string, push: string): boolean {
    return this.#stored(id).pushes.includes(push);
  }

  setName(id: string, name: string): void {
    this.#stored(id).name = name;
    this.#writeIndex();
  }

  remove(id: string): void {
    this.#stored(id);
    this.#entries.delete(id);
    this.#writeIndex();
    rmSync(this.#workbookPath(id), { force: true });
    rmSync(this.copyPath(id), { force: true });
  }

  copyPath(id: string): string {
    return this.#path(id, "xlsx");
  }

  replaceCopy(id: string, write: (path: string) => void): void {
    const temporary = this.#path(id, "new.xlsx");
    rmSync(temporary, { force: true });
    write(temporary);
    renameSync(temporary, this.copyPath(id));
  }

  hasOldCopy(id: string): boolean {
    const copy = this.copyPath(id);
    return !existsSync(copy) || statSync(copy).mtimeMs < statSync(this.#workbookPath(id)).mtimeMs;
  }

  #stored(id: string): StoredEntry {
    const entry = this.#entries.get(id);
    if (!entry) throw new MissingSpreadsheet("This spreadsheet does not exist any more.");
    return entry;
  }

  #withName(name: string): SpreadsheetEntry | undefined {
    const wanted = name.toLowerCase();
    return this.list().find((entry) => entry.name.toLowerCase() === wanted);
  }

  #path(id: string, extension: string): string {
    if (!ID.test(id)) throw new MissingSpreadsheet("This is not the id of a spreadsheet.");
    return join(this.#folder, `${id}.${extension}`);
  }

  #workbookPath(id: string): string {
    return this.#path(id, "ic");
  }

  #indexPath(): string {
    return join(this.#folder, "index.json");
  }

  #writeIndex(): void {
    writeAtomically(this.#indexPath(), JSON.stringify(Object.fromEntries(this.#entries), null, 2));
  }

  #readIndex(): Map<string, StoredEntry> {
    try {
      const stored: unknown = JSON.parse(readFileSync(this.#indexPath(), "utf8"));
      return new Map(Object.entries(stored ?? {}).filter((item): item is [string, StoredEntry] => ID.test(item[0]) && isStoredEntry(item[1])));
    } catch {
      return new Map();
    }
  }

  #addUnlisted(): void {
    for (const file of readdirSync(this.#folder)) {
      const id = WORKBOOK_FILE.exec(file)?.[1];
      if (!id || this.#entries.has(id)) continue;
      const time = statSync(this.#workbookPath(id)).mtimeMs;
      this.#entries.set(id, { name: this.freeName(this.#nameInFile(id)), createdAt: time, updatedAt: time, pushes: [] });
    }
  }

  #nameInFile(id: string): string {
    try {
      return checkName(UserModel.fromBytes(readFileSync(this.#workbookPath(id)), "en").getName());
    } catch {
      return "Recovered spreadsheet";
    }
  }

  #removeListedWithoutFile(): void {
    for (const id of this.#entries.keys()) if (!existsSync(this.#workbookPath(id))) this.#entries.delete(id);
  }
}
