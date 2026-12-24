import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { UserModel } from "@ironcalc/nodejs";
import { applyChanges, calculateOnce, hasChanges } from "../shared/changes.ts";
import type { OpenedSpreadsheet, SpreadsheetEntry, Update } from "../shared/protocol.ts";
import { checkName, type Library } from "./library.ts";
import {
  MAX_OPEN_WORKBOOKS,
  MAX_REMEMBERED_CHANGES,
  MAX_REMEMBERED_CHANGE_BYTES,
  MAX_WORKBOOK_BYTES,
  MEGABYTE,
} from "../shared/limits.ts";

type OpenWorkbook = { model: UserModel; session: string; version: number; changes: Uint8Array[] };
type Push = { revision: string; change: Uint8Array; changeId: string };

const COPY_DELAY_MS = 2_000;

const base64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");
const revisionOf = ({ session, version }: OpenWorkbook) => `${session}-${version}`;

class TooLargeError extends Error {}

export function serialize(model: UserModel): Uint8Array {
  const bytes = model.toBytes();
  if (bytes.length > MAX_WORKBOOK_BYTES)
    throw new TooLargeError(
      `A spreadsheet can take at most ${MAX_WORKBOOK_BYTES / MEGABYTE} MB. This change would exceed that and was not saved.`,
    );
  return bytes;
}

function forgetOldChanges(changes: Uint8Array[]): void {
  let size = changes.reduce((sum, change) => sum + change.length, 0);
  while (changes.length > MAX_REMEMBERED_CHANGES || size > MAX_REMEMBERED_CHANGE_BYTES)
    size -= changes.shift()?.length ?? 0;
}

function changesSince(workbook: OpenWorkbook, revision: string): Uint8Array[] | null {
  const [session, version] = revision.split("-");
  const missed = workbook.version - Number(version);
  if (session !== workbook.session || !(missed >= 0 && missed <= workbook.changes.length)) return null;
  return workbook.changes.slice(workbook.changes.length - missed);
}

export class Workbooks {
  readonly #library: Library;
  readonly #open = new Map<string, OpenWorkbook>();
  readonly #copies = new Map<string, NodeJS.Timeout>();

  constructor(library: Library) {
    this.#library = library;
  }

  create(name: string, model: UserModel): SpreadsheetEntry {
    model.setName(name);
    const entry = this.#library.add(name, serialize(model));
    this.#scheduleCopy(entry.id);
    return entry;
  }

  duplicate(id: string): SpreadsheetEntry {
    const copy = UserModel.fromBytes(this.#opened(id).model.toBytes(), "en");
    return this.create(this.#library.freeName(this.#library.entry(id).name), copy);
  }

  read<Result>(id: string, look: (model: UserModel) => Result): Result {
    return look(this.#opened(id).model);
  }

  change<Result>(id: string, edit: (model: UserModel) => Result): Result {
    return this.#attempt(id, (workbook) => {
      const result = calculateOnce(workbook.model, () => edit(workbook.model));
      const change = workbook.model.flushSendQueue();
      if (hasChanges(change)) this.#commit(id, workbook, change);
      return result;
    });
  }

  rename(id: string, wanted: string): SpreadsheetEntry {
    const name = checkName(wanted);
    const current = this.#library.entry(id);
    if (name.toLowerCase() !== current.name.toLowerCase() && this.#library.isTaken(name))
      throw new Error(`There is already a spreadsheet named "${name}".`);
    this.change(id, (model) => model.setName(name));
    this.#library.setName(id, name);
    return this.#library.entry(id);
  }

  remove(id: string): void {
    this.#library.remove(id);
    this.#open.delete(id);
    clearTimeout(this.#copies.get(id));
    this.#copies.delete(id);
  }

  opened(id: string): OpenedSpreadsheet {
    const workbook = this.#opened(id);
    return {
      id,
      name: this.#library.entry(id).name,
      revision: revisionOf(workbook),
      copy: base64(workbook.model.toBytes()),
    };
  }

  pull(id: string, revision: string): Update {
    const workbook = this.#opened(id);
    const changes = changesSince(workbook, revision);
    if (!changes) return this.#fullUpdate(id);
    return { ...this.#state(id), changes: changes.map(base64) };
  }

  push(id: string, { revision, change, changeId }: Push): Update {
    if (this.#library.hasPush(id, changeId)) return this.#fullUpdate(id);
    const wasCurrent = revision === revisionOf(this.#opened(id));
    if (!this.#applies(id, change)) return { ...this.#fullUpdate(id), wasRejected: true };
    try {
      this.#attempt(id, (workbook) => this.#commit(id, workbook, change, changeId));
    } catch (error) {
      if (error instanceof TooLargeError) return { ...this.#fullUpdate(id), wasRejected: true };
      throw error;
    }
    return wasCurrent ? this.#state(id) : this.#fullUpdate(id);
  }

  xlsx(id: string): Uint8Array {
    this.#refreshCopyUnlessDamaged(id);
    return readFileSync(this.#library.copyPath(id));
  }

  refreshOldCopies(): void {
    const old = this.#library.list().filter(({ id }) => this.#library.hasOldCopy(id));
    old.forEach(({ id }, position) => this.#scheduleCopy(id, position * 50));
  }

  finishCopies(): void {
    for (const id of [...this.#copies.keys()]) this.#finishCopy(id);
  }

  #opened(id: string): OpenWorkbook {
    const known = this.#open.get(id);
    const workbook = known ?? { model: this.#load(id), session: randomUUID().slice(0, 8), version: 0, changes: [] };
    this.#open.delete(id);
    this.#open.set(id, workbook);
    const [oldest] = this.#open.keys();
    if (this.#open.size > MAX_OPEN_WORKBOOKS && oldest) this.#open.delete(oldest);
    return workbook;
  }

  #load(id: string): UserModel {
    const bytes = this.#library.load(id);
    try {
      return UserModel.fromBytes(bytes, "en");
    } catch {
      const hint = existsSync(this.#library.copyPath(id)) ? " Its last XLSX copy can still be exported." : "";
      throw new Error(`The file of "${this.#library.entry(id).name}" is damaged and cannot be opened.${hint}`);
    }
  }

  #attempt<Result>(id: string, work: (workbook: OpenWorkbook) => Result): Result {
    try {
      return work(this.#opened(id));
    } catch (error) {
      this.#open.delete(id);
      throw error;
    }
  }

  #applies(id: string, change: Uint8Array): boolean {
    const { model } = this.#opened(id);
    try {
      applyChanges(model, [change]);
      return true;
    } catch {
      this.#open.delete(id);
      return false;
    }
  }

  #commit(id: string, workbook: OpenWorkbook, change: Uint8Array, changeId?: string): void {
    this.#library.save(id, serialize(workbook.model), changeId);
    workbook.version += 1;
    workbook.changes.push(change);
    forgetOldChanges(workbook.changes);
    this.#scheduleCopy(id);
  }

  #state(id: string): Update {
    return { revision: revisionOf(this.#opened(id)), name: this.#library.entry(id).name };
  }

  #fullUpdate(id: string): Update {
    return { ...this.#state(id), copy: base64(this.#opened(id).model.toBytes()) };
  }

  #scheduleCopy(id: string, delay = COPY_DELAY_MS): void {
    if (!this.#copies.has(id))
      this.#copies.set(
        id,
        setTimeout(() => this.#finishCopy(id), delay),
      );
  }

  #finishCopy(id: string): void {
    clearTimeout(this.#copies.get(id));
    this.#copies.delete(id);
    try {
      this.#refreshCopy(id);
    } catch (error) {
      console.error(`The XLSX copy of ${id} could not be written: ${error instanceof Error ? error.message : error}`);
    }
  }

  #refreshCopy(id: string): void {
    const { model } = this.#opened(id);
    this.#library.replaceCopy(id, (path) => model.saveToXlsx(path));
  }

  #refreshCopyUnlessDamaged(id: string): void {
    try {
      this.#opened(id);
    } catch (error) {
      if (existsSync(this.#library.copyPath(id))) return;
      throw error;
    }
    this.#refreshCopy(id);
  }
}
