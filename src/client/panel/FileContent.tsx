import type { SavedFile } from "../../shared/files.ts";
import { fileUrl } from "../api.ts";
import { EmptyNote, ErrorNote } from "../ui/Notes.tsx";
import { nameOf, visibleName } from "./filePaths.ts";
import { TextFile } from "./TextFile.tsx";
import { useFileDraft } from "./useFileDraft.ts";

const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

type Props = { agentId: string; path: string; version: unknown; onSaved: (saved: SavedFile) => void };

export function FileContent({ agentId, path, version, onSaved }: Props) {
  const draft = useFileDraft({ agentId, path, version, onSaved });
  const { opened, error } = draft;
  if (!opened) return error ? <ErrorNote>{error}</ErrorNote> : <p className="text-muted">Loading</p>;
  if (opened.text !== null) return <TextFile name={nameOf(path)} opened={opened} draft={draft} />;
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (opened.imageType && opened.size <= MAX_IMAGE_BYTES)
    return (
      <div>
        <img
          key={String(version)}
          src={`${fileUrl(agentId, path)}&version=${version}`}
          alt={visibleName(path)}
          className="max-w-full rounded-lg border border-line"
        />
      </div>
    );
  return <EmptyNote>This file cannot be shown here. Download it to open it.</EmptyNote>;
}
