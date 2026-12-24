import { IronCalc } from "@ironcalc/workbook";
import { useMemo, useState } from "react";
import { Dialog } from "../../common/view/Dialog.tsx";
import { BACK } from "../../common/view/drawings.ts";
import { Icon } from "../../common/view/Icon.tsx";
import { Menu } from "../../common/view/Menu.tsx";
import { Message } from "../../common/view/Message.tsx";
import type { Theme } from "../../common/view/applyTheme.ts";
import { useAction } from "../../common/view/useAction.ts";
import type { Api } from "./api.ts";
import { RenameDialog } from "./RenameDialog.tsx";
import type { SyncState } from "./sync.ts";
import { gridTheme } from "./theme.ts";
import { useDescribedSelection } from "./useDescribedSelection.ts";
import { useSpreadsheet } from "./useSpreadsheet.ts";

type Props = {
  api: Api;
  id: string;
  changes: number;
  theme: Theme;
  isFromFiles: boolean;
  say: (text: string) => void;
  onClose: () => void;
};

const STATE_LABELS: Record<SyncState["kind"], string> = {
  saved: "Saved",
  saving: "Saving",
  failed: "Not saved",
  missing: "Deleted",
};

export function SpreadsheetPage({ api, id, changes, theme, isFromFiles, say, onClose }: Props) {
  const { model, redraws, name, state, error, finishSaving, retry, setName } = useSpreadsheet(api, id, changes, () =>
    say(
      "Your last change could not be kept. Either the spreadsheet was changed elsewhere at the same time, or it would be larger than 10 MB.",
    ),
  );
  useDescribedSelection(api, id, name, model);
  const [asking, setAsking] = useState<"rename" | "leave">();
  const { error: actionError, run, clearError } = useAction();

  const grid = useMemo(
    () => model && <IronCalc model={model} themeVariables={gridTheme(theme)} />,
    [model, redraws, theme],
  );
  const close = async () => ((await finishSaving()) ? onClose() : setAsking("leave"));
  const withSavedFile = (work: (worksheet: number) => Promise<void>) =>
    run(async () => {
      if (!(await finishSaving())) throw new Error("Your last changes are not saved yet. Try again in a moment.");
      await work(model?.getSelectedSheet() ?? 0);
    });
  const save = (format: "xlsx" | "csv") => () =>
    withSavedFile(async (worksheet) => say(`Saved as ${await api.saveToFiles(id, format, worksheet)}`));
  const actions = [
    { label: "Rename", run: () => setAsking("rename") },
    { label: "Download as XLSX", run: () => withSavedFile(() => api.download(id, "xlsx")) },
    { label: "Download worksheet as CSV", run: () => withSavedFile((worksheet) => api.download(id, "csv", worksheet)) },
    ...(isFromFiles
      ? [
          { label: "Save to files as XLSX", run: save("xlsx") },
          { label: "Save worksheet to files as CSV", run: save("csv") },
        ]
      : []),
  ];

  return (
    <main className="ui spreadsheet-page">
      <header className="controls">
        <button
          type="button"
          className="quiet square"
          aria-label="All spreadsheets"
          title="All spreadsheets"
          onClick={close}
        >
          <Icon drawing={BACK} />
        </button>
        <h1>
          <button type="button" className="quiet" title="Rename" disabled={!model} onClick={() => setAsking("rename")}>
            {name}
          </button>
        </h1>
        {model && (
          <span role="status" className={`state ${state.kind}`}>
            {STATE_LABELS[state.kind]}
          </span>
        )}
        {model && <Menu label="Actions" actions={actions} />}
      </header>
      {error && <Message text={error} />}
      {actionError && <Message text={actionError} onClose={clearError} />}
      {state.kind === "failed" && (
        <Message
          text={`Your changes are not saved: ${state.message} Trying again every few seconds.`}
          action={{ label: "Try now", run: retry }}
        />
      )}
      {state.kind === "missing" && (
        <Message
          text="This spreadsheet was deleted. Changes are not saved any more."
          action={{ label: "All spreadsheets", run: onClose }}
        />
      )}
      <div className="grid">{grid}</div>
      {asking === "rename" && (
        <RenameDialog api={api} spreadsheet={{ id, name }} onRenamed={setName} onClose={() => setAsking(undefined)} />
      )}
      {asking === "leave" && (
        <Dialog
          title="Leave without saving?"
          confirmLabel="Leave"
          isDangerous
          isBusy={false}
          onConfirm={onClose}
          onClose={() => setAsking(undefined)}
        >
          <p>Your last changes could not be saved. They are lost if you leave now.</p>
        </Dialog>
      )}
    </main>
  );
}
