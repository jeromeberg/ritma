import { useState } from "react";
import type { FileEntry } from "../../shared/files.ts";
import type { PluginSummary } from "../../shared/plugins.ts";
import type { AgentSummary } from "../../shared/types.ts";
import { api } from "../api.ts";
import { Button, IconButton } from "../ui/Button.tsx";
import { ConfirmButton } from "../ui/ConfirmButton.tsx";
import { FilePicker } from "../ui/FilePicker.tsx";
import { ErrorNote } from "../ui/Notes.tsx";
import { useAction } from "../useAction.ts";
import { FilePreview } from "./FilePreview.tsx";
import { joinPath, parentOf, visibleName } from "./filePaths.ts";
import { FolderList } from "./FolderList.tsx";
import { OpenedFile } from "./OpenedFile.tsx";
import { useUploads } from "./useUploads.ts";
import { useLoaded } from "../useLoaded.ts";

const PAGE = 500;

function FolderPath({ folder, onOpen }: { folder: string; onOpen: (folder: string) => void }) {
  const parts = folder.split("/").filter(Boolean);
  const steps = [
    { name: "workspace", path: "" },
    ...parts.map((name, index) => ({ name, path: parts.slice(0, index + 1).join("/") })),
  ];
  return (
    <nav aria-label="Folder" className="flex min-w-0 flex-1 flex-wrap items-center gap-x-0.5">
      {steps.map(({ name, path }, index) => (
        <span key={path} className="inline-flex min-w-0 items-center gap-0.5">
          {index > 0 && (
            <span aria-hidden="true" className="text-muted">
              /
            </span>
          )}
          <button
            type="button"
            title={visibleName(name)}
            aria-current={path === folder ? "location" : undefined}
            onClick={() => onOpen(path)}
            className="max-w-32 truncate rounded px-1 py-0.5 text-muted hover:bg-ink/8 hover:text-ink aria-[current]:font-medium aria-[current]:text-ink max-md:py-2"
          >
            {visibleName(name)}
          </button>
        </span>
      ))}
    </nav>
  );
}

type FolderProps = {
  agent: AgentSummary;
  folder: string;
  onFolder: (folder: string) => void;
  onFile: (entry: FileEntry) => void;
};

function FolderView({ agent, folder, onFolder, onFile }: FolderProps) {
  const [limit, setLimit] = useState(PAGE);
  const { data, error, loading, refresh } = useLoaded(
    () => api.folder(agent.id, folder, limit),
    `${agent.workspaceChanges}/${limit}`,
  );
  const uploads = useUploads(agent.id, folder, refresh);
  const removal = useAction();
  const removeFolder = async () => {
    if (await removal.run(() => api.removeFile(agent.id, folder))) onFolder(parentOf(folder));
  };
  return (
    <div
      {...uploads.dropArea}
      className={`grid min-h-full grid-cols-[minmax(0,1fr)] content-start gap-3 rounded-xl ${uploads.dragging ? "bg-tone-soft outline-2 outline-dashed -outline-offset-2 outline-tone" : ""}`}
    >
      <div className="flex items-start gap-1">
        <FolderPath folder={folder} onOpen={onFolder} />
        <IconButton icon="refresh" label="Refresh" disabled={loading} onClick={() => void refresh()} />
      </div>
      <div className="flex flex-wrap gap-2">
        <FilePicker label="Files to upload" onFiles={(files) => files.length > 0 && void uploads.upload(files)}>
          {(open) => (
            <Button icon="upload" disabled={uploads.busy} onClick={open}>
              Upload
            </Button>
          )}
        </FilePicker>
      </div>
      <p role="status" className="px-1 text-muted wrap-anywhere empty:hidden">
        {uploads.note}
      </p>
      <ErrorNote>{uploads.error || removal.error || error}</ErrorNote>
      {data ? (
        <FolderList
          folder={data}
          onOpen={(entry) => (entry.kind === "folder" ? onFolder(joinPath(folder, entry.name)) : onFile(entry))}
          onMore={() => setLimit(limit + PAGE)}
        />
      ) : (
        !error && <p className="px-1 text-muted">Loading</p>
      )}
      {folder && data && (
        <div className="px-1 pt-2">
          <ConfirmButton
            icon="trash"
            label="Delete this folder"
            question="Delete it with everything in it?"
            disabled={removal.busy}
            onConfirm={removeFolder}
          />
        </div>
      )}
    </div>
  );
}

export function FilesTab({
  agent,
  plugins,
  startFolder,
}: {
  agent: AgentSummary;
  plugins: PluginSummary[];
  startFolder: string;
}) {
  const [folder, setFolder] = useState(startFolder);
  const [file, setFile] = useState<FileEntry>();
  const [openedWith, setOpenedWith] = useState<string>();
  const opener = plugins.find(({ id, enabled }) => enabled && id === openedWith);
  const openFolder = (path: string) => {
    setFile(undefined);
    setFolder(path);
  };
  const close = () => setFile(undefined);
  if (file && opener)
    return (
      <OpenedFile
        agentId={agent.id}
        path={joinPath(folder, file.name)}
        plugin={opener}
        onClose={() => setOpenedWith(undefined)}
      />
    );
  if (file)
    return (
      <FilePreview
        agentId={agent.id}
        path={joinPath(folder, file.name)}
        version={agent.workspaceChanges}
        entry={file}
        plugins={plugins}
        onOpenWith={({ id }) => setOpenedWith(id)}
        onClose={close}
        onDeleted={close}
        onSaved={({ size, changedAt }) => setFile({ ...file, size, changedAt })}
      />
    );
  return <FolderView key={folder} agent={agent} folder={folder} onFolder={openFolder} onFile={setFile} />;
}
