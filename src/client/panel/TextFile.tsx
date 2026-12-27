import { lazy, Suspense, useState } from "react";
import type { FilePreview } from "../../shared/files.ts";
import { Markdown } from "../Markdown.tsx";
import { Button } from "../ui/Button.tsx";
import { ErrorNote } from "../ui/Notes.tsx";
import { Tabs } from "../ui/Tabs.tsx";
import type { FileDraft } from "./useFileDraft.ts";

const CodeEditor = lazy(() => import("./CodeEditor.tsx"));

type View = "code" | "preview";

const VIEWS = { code: { label: "Code" }, preview: { label: "Preview" } };

function SaveBar({ draft }: { draft: FileDraft }) {
  return (
    <div className="flex items-center justify-end gap-2">
      <span role="status" className="mr-auto text-xs text-muted">
        {draft.isChanged ? "Unsaved changes" : draft.note}
      </span>
      <Button disabled={draft.busy} onClick={draft.reload}>
        Reload
      </Button>
      <Button variant="primary" disabled={draft.busy || !draft.isChanged} onClick={draft.save}>
        Save
      </Button>
    </div>
  );
}

export function TextFile({ name, opened, draft }: { name: string; opened: FilePreview; draft: FileDraft }) {
  const isMarkdown = /\.(md|markdown)$/i.test(name);
  const [view, setView] = useState<View>(isMarkdown ? "preview" : "code");
  const [codeWasShown, setCodeWasShown] = useState(!isMarkdown);
  const isReadOnly = opened.fingerprint === null;
  const select = (selected: View) => {
    setView(selected);
    if (selected === "code") setCodeWasShown(true);
  };
  return (
    <div className="flex min-h-80 flex-1 flex-col gap-2">
      {!opened.isWhole && (
        <p className="text-attention">Only the beginning is shown. Download the file to see all of it.</p>
      )}
      {isMarkdown && <Tabs label="View" tabs={VIEWS} selected={view} onSelect={select} />}
      {!isReadOnly && <SaveBar draft={draft} />}
      <ErrorNote>{draft.error}</ErrorNote>
      {view === "preview" && (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <Markdown text={draft.text} />
        </div>
      )}
      {codeWasShown && (
        <div className={view === "code" ? "min-h-0 flex-1" : "hidden"}>
          <Suspense fallback={<p className="text-muted">Loading</p>}>
            <CodeEditor
              key={String(isReadOnly)}
              name={name}
              loadedText={draft.loadedText}
              isReadOnly={isReadOnly}
              onChange={draft.change}
              onSave={draft.save}
            />
          </Suspense>
        </div>
      )}
    </div>
  );
}
