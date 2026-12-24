import { fromBase64, toBase64 } from "../../common/view/base64.ts";
import { applyChanges, hasChanges } from "../shared/changes.ts";
import { MAX_FILE_BYTES } from "../shared/limits.ts";
import type { Update } from "../shared/protocol.ts";
import { newId } from "./newId.ts";

export type SyncedModel = {
  flushSendQueue(): Uint8Array;
  applyExternalDiffs(changes: Uint8Array): void;
  pauseEvaluation(): void;
  resumeEvaluation(): void;
  evaluate(): void;
};
export type Remote = {
  pull: (revision: string) => Promise<Update>;
  push: (push: { revision: string; change: string; changeId: string }) => Promise<Update>;
};
export type SyncState =
  { kind: "saved" } | { kind: "saving" } | { kind: "failed"; message: string } | { kind: "missing" };
export type SyncEvents<Model> = {
  onState: (state: SyncState) => void;
  onModel: (model: Model) => void;
  onName: (name: string) => void;
  onLostChange: () => void;
};
type Options<Model> = {
  model: Model;
  revision: string;
  remote: Remote;
  load: (copy: Uint8Array, previous: Model) => Model;
  events: SyncEvents<Model>;
};
type Batch = { change: string; changeId: string };

const MAX_CHANGE_CHARACTERS = Math.floor(MAX_FILE_BYTES / 3) * 4;

const newBatch = (change: Uint8Array): Batch => ({ change: toBase64(change), changeId: newId() });
const describe = (error: unknown) => (error instanceof Error ? error.message : String(error));

export class Sync<Model extends SyncedModel> {
  #model: Model;
  #revision: string;
  #pending: Batch | null = null;
  #isStale = false;
  #state: SyncState = { kind: "saved" };
  #running: Promise<void> | null = null;
  readonly #remote: Remote;
  readonly #load: Options<Model>["load"];
  readonly #events: SyncEvents<Model>;

  constructor({ model, revision, remote, load, events }: Options<Model>) {
    this.#model = model;
    this.#revision = revision;
    this.#remote = remote;
    this.#load = load;
    this.#events = events;
  }

  get isSaved(): boolean {
    this.#collect();
    return this.#pending === null;
  }

  sendLocalChanges(): Promise<void> {
    if (this.#state.kind === "failed" || this.#state.kind === "missing") return Promise.resolve();
    this.#collect();
    return this.#pending ? this.run() : Promise.resolve();
  }

  fetchRemoteChanges(): Promise<void> {
    this.#isStale = true;
    return this.run();
  }

  run(): Promise<void> {
    this.#running ??= this.#exchange().finally(() => {
      this.#running = null;
    });
    return this.#running;
  }

  async #exchange(): Promise<void> {
    try {
      while (this.#hasWork()) await (this.#pending ? this.#push(this.#pending) : this.#pull());
      this.#setState({ kind: "saved" });
    } catch (error) {
      this.#isStale = true;
      this.#setState({ kind: "failed", message: describe(error) });
    }
  }

  #hasWork(): boolean {
    this.#collect();
    return this.#state.kind !== "missing" && (this.#pending !== null || this.#isStale);
  }

  #collect(): void {
    if (this.#pending) return;
    const change = this.#model.flushSendQueue();
    if (hasChanges(change)) this.#pending = newBatch(change);
  }

  async #push(batch: Batch): Promise<void> {
    if (batch.change.length > MAX_CHANGE_CHARACTERS) return this.#dropPending();
    this.#setState({ kind: "saving" });
    const update = await this.#remote.push({ revision: this.#revision, ...batch });
    if (this.#isMissing(update)) return;
    this.#pending = null;
    if (update.copy) this.#replaceModel(update.copy);
    if (update.wasRejected) this.#events.onLostChange();
    this.#accept(update);
  }

  #dropPending(): void {
    this.#pending = null;
    this.#revision = "";
    this.#isStale = true;
    this.#events.onLostChange();
  }

  async #pull(): Promise<void> {
    this.#isStale = false;
    const update = await this.#remote.pull(this.#revision);
    if (this.#isMissing(update)) return;
    this.#collect();
    if (this.#pending) return;
    if (update.copy) this.#replaceModel(update.copy);
    else if (update.changes?.length && !this.#applied(update.changes)) return;
    this.#accept(update);
  }

  #applied(changes: string[]): boolean {
    try {
      applyChanges(this.#model, changes.map(fromBase64));
      this.#events.onModel(this.#model);
      return true;
    } catch {
      this.#revision = "";
      this.#isStale = true;
      return false;
    }
  }

  #replaceModel(copy: string): void {
    const unsent = this.#model.flushSendQueue();
    const previous = this.#model;
    this.#model = this.#load(fromBase64(copy), previous);
    if (hasChanges(unsent) && !this.#keepUnsent(unsent)) {
      this.#model = this.#load(fromBase64(copy), previous);
      this.#events.onLostChange();
    }
    this.#events.onModel(this.#model);
  }

  #keepUnsent(unsent: Uint8Array): boolean {
    try {
      applyChanges(this.#model, [unsent]);
      this.#pending = newBatch(unsent);
      return true;
    } catch {
      return false;
    }
  }

  #isMissing(update: Update): boolean {
    if (!update.isMissing) return false;
    this.#pending = null;
    this.#setState({ kind: "missing" });
    return true;
  }

  #accept({ revision, name }: Update): void {
    this.#revision = revision;
    if (name) this.#events.onName(name);
  }

  #setState(state: SyncState): void {
    if (this.#state.kind === "missing" || (state.kind === "saved" && this.#state.kind === "saved")) return;
    this.#state = state;
    this.#events.onState(state);
  }
}
