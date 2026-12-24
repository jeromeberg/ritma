import { useCallback, useEffect, useRef, useState } from "react";
import { PLUS } from "../../common/view/drawings.ts";
import { Icon } from "../../common/view/Icon.tsx";
import { Menu } from "../../common/view/Menu.tsx";
import { Message } from "../../common/view/Message.tsx";
import { useAction } from "../../common/view/useAction.ts";
import type { SpreadsheetEntry } from "../shared/protocol.ts";
import type { Api } from "./api.ts";
import { DeleteDialog } from "./DeleteDialog.tsx";
import { RenameDialog } from "./RenameDialog.tsx";
import { SHEET, UPLOAD } from "./drawings.ts";

type Props = { api: Api; changes: number; onOpen: (id: string) => void };
type Asking = { kind: "rename" | "delete"; spreadsheet: SpreadsheetEntry };

const MINUTE = 60_000;
const STEPS = [
  ["day", 1_440],
  ["hour", 60],
  ["minute", 1],
] as const;
const relativeTime = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

function describeTime(at: number): string {
  const minutes = Math.round((Date.now() - at) / MINUTE);
  if (minutes < 1) return "Changed just now";
  if (minutes > 30 * 1_440) return `Changed ${new Date(at).toLocaleDateString()}`;
  const [unit, size] = STEPS.find(([, size]) => minutes >= size) ?? ["minute", 1];
  return `Changed ${relativeTime.format(-Math.floor(minutes / size), unit)}`;
}

export function SpreadsheetList({ api, changes, onOpen }: Props) {
  const [spreadsheets, setSpreadsheets] = useState<SpreadsheetEntry[]>();
  const [asking, setAsking] = useState<Asking>();
  const picker = useRef<HTMLInputElement>(null);
  const { isBusy, error, run, clearError } = useAction();
  const load = useCallback(async () => setSpreadsheets(await api.list()), [api]);
  useEffect(() => void run(load), [load, changes]);

  const create = () => run(async () => onOpen((await api.create("Untitled spreadsheet")).id));
  const importFile = (file: File | undefined) =>
    file && run(async () => onOpen((await api.importFile(file.name, await file.arrayBuffer())).id));
  const actionsOf = (spreadsheet: SpreadsheetEntry) => [
    { label: "Rename", run: () => setAsking({ kind: "rename", spreadsheet }) },
    {
      label: "Duplicate",
      run: () =>
        run(async () => {
          await api.duplicate(spreadsheet.id);
          await load();
        }),
    },
    { label: "Download as XLSX", run: () => run(() => api.download(spreadsheet.id, "xlsx")) },
    { label: "Download as CSV", run: () => run(() => api.download(spreadsheet.id, "csv")) },
    { label: "Delete", isDangerous: true, run: () => setAsking({ kind: "delete", spreadsheet }) },
  ];

  return (
    <main className="ui controls list-page">
      <header>
        <h1>Spreadsheets</h1>
        <div className="actions">
          <input
            ref={picker}
            type="file"
            accept=".xlsx,.csv"
            hidden
            aria-label="File to import"
            onChange={(event) => {
              void importFile(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          <button type="button" disabled={isBusy} onClick={() => picker.current?.click()}>
            <Icon drawing={UPLOAD} />
            Import
          </button>
          <button type="button" className="primary" disabled={isBusy} onClick={create}>
            <Icon drawing={PLUS} />
            New
          </button>
        </div>
      </header>
      {error && <Message text={error} onClose={clearError} />}
      {spreadsheets?.length === 0 && (
        <div className="empty">
          <Icon drawing={SHEET} />
          <h2>No spreadsheets yet</h2>
          <p>Create one, import an XLSX or CSV file, or ask an agent to log something here.</p>
        </div>
      )}
      {spreadsheets && spreadsheets.length > 0 && (
        <ul>
          {spreadsheets.map((spreadsheet) => (
            <li key={spreadsheet.id}>
              <button type="button" className="open" onClick={() => onOpen(spreadsheet.id)}>
                <Icon drawing={SHEET} />
                <span className="name">{spreadsheet.name}</span>
                <span className="time">{describeTime(spreadsheet.updatedAt)}</span>
              </button>
              <Menu label={`Actions for ${spreadsheet.name}`} actions={actionsOf(spreadsheet)} />
            </li>
          ))}
        </ul>
      )}
      {asking?.kind === "rename" && (
        <RenameDialog
          api={api}
          spreadsheet={asking.spreadsheet}
          onRenamed={() => void run(load)}
          onClose={() => setAsking(undefined)}
        />
      )}
      {asking?.kind === "delete" && (
        <DeleteDialog
          api={api}
          spreadsheet={asking.spreadsheet}
          onDeleted={() => void run(load)}
          onClose={() => setAsking(undefined)}
        />
      )}
    </main>
  );
}
