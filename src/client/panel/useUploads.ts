import { type DragEvent, useState } from "react";
import { api } from "../api.ts";
import { useAction } from "../useAction.ts";
import { visibleName } from "./filePaths.ts";

const isFolder = (item: DataTransferItem) => item.webkitGetAsEntry()?.isDirectory ?? false;

export function useUploads(agentId: string, folder: string, onUploaded: () => void) {
  const [note, setNote] = useState("");
  const [dragging, setDragging] = useState(false);
  const { busy, error, run } = useAction();

  const upload = (files: File[], hasFolder = false) =>
    run(async () => {
      if (hasFolder) throw new Error("Folders cannot be uploaded. Choose the files in them.");
      const renamed: string[] = [];
      for (const [index, file] of files.entries()) {
        setNote(`Uploading ${index + 1} of ${files.length}`);
        const { name } = await api.uploadFile(agentId, folder, file).catch((failure: Error) => {
          setNote("");
          throw new Error(`${file.name}: ${failure.message}`);
        });
        if (name !== file.name)
          renamed.push(`${visibleName(file.name)} already exists, so the new file is ${visibleName(name)}.`);
      }
      setNote(
        [`${files.length === 1 ? "The file was" : `${files.length} files were`} uploaded.`, ...renamed].join(" "),
      );
    }).finally(onUploaded);

  const onDrag = (event: DragEvent) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    event.stopPropagation();
    const isLeaving = event.type === "dragleave" && !event.currentTarget.contains(event.relatedTarget as Node | null);
    if (event.type !== "dragleave" || isLeaving) setDragging(event.type === "dragover");
    if (event.type === "drop" && !busy)
      void upload([...event.dataTransfer.files], [...event.dataTransfer.items].some(isFolder));
  };
  return { upload, note, busy, error, dragging, dropArea: { onDragOver: onDrag, onDragLeave: onDrag, onDrop: onDrag } };
}
