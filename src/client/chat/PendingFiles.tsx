import { IconButton } from "../ui/Button.tsx";
import type { PendingFile } from "./useAttachments.ts";

export function PendingFiles({ files, onRemove }: { files: PendingFile[]; onRemove: (id: string) => void }) {
  if (files.length === 0) return null;
  return (
    <ul aria-label="Attached files" className="flex flex-wrap gap-2 px-3 pt-3">
      {files.map(({ id, name, type, url }) => (
        <li key={id} className="flex max-w-full items-center gap-2 rounded-lg bg-sunken py-1 pr-1 pl-2">
          {type.startsWith("image/") && <img src={url} alt="" className="size-8 rounded object-cover" />}
          <span className="truncate text-xs">{name}</span>
          <IconButton icon="close" label={`Remove ${name}`} onClick={() => onRemove(id)} className="size-6" />
        </li>
      ))}
    </ul>
  );
}
