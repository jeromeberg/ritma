import type { FileEntry, Folder } from "../../shared/files.ts";
import { formatSize, formatTime } from "../format.ts";
import { Button } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import { EmptyNote } from "../ui/Notes.tsx";
import { visibleName } from "./filePaths.ts";

const ICONS = { folder: "folder", file: "file", other: "question" } as const;

function EntryRow({ entry, onOpen }: { entry: FileEntry; onOpen: () => void }) {
  const { name, kind, size, changedAt, isLink } = entry;
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        title={visibleName(name)}
        className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-ink/6 max-md:min-h-11"
      >
        <Icon name={ICONS[kind]} className={`size-4 ${kind === "folder" ? "text-tone" : "text-muted"}`} />
        <span className="min-w-0 flex-1">
          <span className="block truncate">{visibleName(name)}</span>
          <span className="block truncate text-xs text-muted">
            {kind === "folder" ? "" : `${formatSize(size)}, `}
            {formatTime(changedAt)}
            {isLink ? ", link" : ""}
          </span>
        </span>
      </button>
    </li>
  );
}

type Props = { folder: Folder; onOpen: (entry: FileEntry) => void; onMore: () => void };

export function FolderList({ folder: { entries, total }, onOpen, onMore }: Props) {
  if (total === 0) return <EmptyNote>This folder is empty. Drop files here to add them.</EmptyNote>;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <ul className="grid grid-cols-[minmax(0,1fr)]">
        {entries.map((entry) => (
          <EntryRow key={entry.name} entry={entry} onOpen={() => onOpen(entry)} />
        ))}
      </ul>
      {entries.length < total && (
        <div className="flex flex-wrap items-center gap-2 px-2 text-muted">
          <span>
            {entries.length.toLocaleString()} of {total.toLocaleString()} shown
          </span>
          <Button onClick={onMore}>Show more</Button>
        </div>
      )}
    </div>
  );
}
