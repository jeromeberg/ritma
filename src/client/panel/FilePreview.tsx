import type { FileEntry, SavedFile } from "../../shared/files.ts";
import type { PluginSummary } from "../../shared/plugins.ts";
import { api, fileUrl } from "../api.ts";
import { formatSize, formatTime } from "../format.ts";
import { Button, buttonClass, IconButton } from "../ui/Button.tsx";
import { ConfirmButton } from "../ui/ConfirmButton.tsx";
import { Icon } from "../ui/Icon.tsx";
import { EmptyNote, ErrorNote } from "../ui/Notes.tsx";
import { confirmLeaving } from "../unsavedChanges.ts";
import { useAction } from "../useAction.ts";
import { FileContent } from "./FileContent.tsx";
import { extensionOf, visibleName } from "./filePaths.ts";
import { FileScreen } from "./FileScreen.tsx";

type Props = {
  agentId: string;
  path: string;
  version: unknown;
  entry: FileEntry;
  plugins: PluginSummary[];
  onOpenWith: (plugin: PluginSummary) => void;
  onClose: () => void;
  onDeleted: () => void;
  onSaved: (saved: SavedFile) => void;
};

export function FilePreview(props: Props) {
  const { agentId, path, version, entry, plugins, onOpenWith, onClose, onDeleted, onSaved } = props;
  const { busy, error, run } = useAction();
  const openers =
    entry.kind === "file"
      ? plugins.filter(({ enabled, opens }) => enabled && opens.includes(extensionOf(entry.name)))
      : [];
  const viewer = openers.find(({ page }) => !page);
  const remove = async () => {
    if (await run(() => api.removeFile(agentId, path))) onDeleted();
  };
  return (
    <div className="flex h-full flex-col gap-3">
      <header className="flex items-center gap-1.5">
        <IconButton
          icon="chevronLeft"
          label="Back to the folder"
          onClick={() => confirmLeaving("panel") && onClose()}
        />
        <h3 className="min-w-0 flex-1 wrap-anywhere">{visibleName(entry.name)}</h3>
      </header>
      <p className="text-xs text-muted">
        {formatSize(entry.size)}, {formatTime(entry.changedAt)}
        {entry.isLink ? ", a link" : ""}
      </p>
      <div className="flex flex-wrap gap-2">
        {openers
          .filter(({ page }) => page)
          .map((plugin) => (
            <Button key={plugin.id} variant="primary" onClick={() => confirmLeaving("panel") && onOpenWith(plugin)}>
              Open with {plugin.name}
            </Button>
          ))}
        {entry.kind === "file" && (
          <a href={fileUrl(agentId, path)} download className={buttonClass()}>
            <Icon name="download" className="size-4" />
            Download
          </a>
        )}
        <ConfirmButton icon="trash" label="Delete" question="Delete it for good?" disabled={busy} onConfirm={remove} />
      </div>
      <ErrorNote>{error}</ErrorNote>
      {viewer && <FileScreen key={path} agentId={agentId} path={path} plugin={viewer} />}
      {entry.kind === "file" && !viewer && (
        <FileContent agentId={agentId} path={path} version={version} onSaved={onSaved} />
      )}
      {entry.kind !== "file" && <EmptyNote>This is not a file in the workspace, so it cannot be opened.</EmptyNote>}
    </div>
  );
}
