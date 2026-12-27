import type { FileEntry } from "../../shared/files.ts";
import type { PluginSummary } from "../../shared/plugins.ts";
import { api, fileUrl } from "../api.ts";
import { formatSize, formatTime } from "../format.ts";
import { Markdown } from "../Markdown.tsx";
import { Button, buttonClass, IconButton } from "../ui/Button.tsx";
import { ConfirmButton } from "../ui/ConfirmButton.tsx";
import { Icon } from "../ui/Icon.tsx";
import { EmptyNote, ErrorNote } from "../ui/Notes.tsx";
import { useAction } from "../useAction.ts";
import { extensionOf, visibleName } from "./filePaths.ts";
import { FileScreen } from "./FileScreen.tsx";
import { useLoaded } from "../useLoaded.ts";

const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

type ContentProps = { agentId: string; path: string; version: unknown };

function FileContent({ agentId, path, version }: ContentProps) {
  const { data, error } = useLoaded(() => api.previewFile(agentId, path), version);
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!data) return <p className="text-muted">Loading</p>;
  if (data.imageType && data.size <= MAX_IMAGE_BYTES)
    return (
      <img
        key={String(version)}
        src={`${fileUrl(agentId, path)}&version=${version}`}
        alt={visibleName(path)}
        className="max-w-full rounded-lg border border-line"
      />
    );
  if (data.text === null) return <EmptyNote>This file cannot be shown here. Download it to open it.</EmptyNote>;
  if (data.text === "") return <EmptyNote>This file is empty.</EmptyNote>;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
      {!data.isWhole && (
        <p className="text-attention">Only the beginning is shown. Download the file to see all of it.</p>
      )}
      {/\.(md|markdown)$/i.test(path) ? (
        <Markdown text={data.text} />
      ) : (
        <pre className="rounded-lg bg-sunken p-3">{data.text}</pre>
      )}
    </div>
  );
}

type Props = ContentProps & {
  entry: FileEntry;
  plugins: PluginSummary[];
  onOpenWith: (plugin: PluginSummary) => void;
  onClose: () => void;
  onDeleted: () => void;
};

export function FilePreview({ agentId, path, version, entry, plugins, onOpenWith, onClose, onDeleted }: Props) {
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
    <div className="flex min-h-full flex-col gap-3 *:min-w-0">
      <header className="flex items-center gap-1.5">
        <IconButton icon="chevronLeft" label="Back to the folder" onClick={onClose} />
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
            <Button key={plugin.id} variant="primary" onClick={() => onOpenWith(plugin)}>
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
      {entry.kind === "file" && !viewer && <FileContent agentId={agentId} path={path} version={version} />}
      {entry.kind !== "file" && <EmptyNote>This is not a file in the workspace, so it cannot be opened.</EmptyNote>}
    </div>
  );
}
