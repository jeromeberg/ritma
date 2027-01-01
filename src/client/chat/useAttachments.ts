import { type RefObject, useEffect, useRef, useState } from "react";
import {
  type Attachment,
  ATTACHMENT_LIMIT_TEXT,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS,
} from "../../shared/attachments.ts";
import { isInFront } from "./frontComposer.ts";

export type PendingFile = { id: string; name: string; type: string; url: string };

function readFile(file: File): Promise<PendingFile> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve({
        id: crypto.getRandomValues(new Uint32Array(2)).join("-"),
        name: file.name,
        type: file.type,
        url: String(reader.result),
      });
    reader.onerror = () => reject(new Error(`${file.name} could not be read`));
    reader.readAsDataURL(file);
  });
}

export const toAttachment = ({ name, type, url }: PendingFile): Attachment => ({
  name,
  type,
  data: url.slice(url.indexOf(",") + 1),
});

export function useAttachments(
  run: (work: () => Promise<unknown>) => Promise<boolean>,
  field: RefObject<HTMLElement | null>,
) {
  const [files, setFiles] = useState<PendingFile[]>([]);
  const add = (chosen: Iterable<File>) => {
    const added = [...chosen];
    if (added.length === 0) return;
    void run(async () => {
      const tooLarge = added.find((file) => file.size > MAX_ATTACHMENT_BYTES);
      if (tooLarge) throw new Error(`${tooLarge.name} is larger than ${ATTACHMENT_LIMIT_TEXT}`);
      if (files.length + added.length > MAX_ATTACHMENTS) throw new Error(`Attach at most ${MAX_ATTACHMENTS} files`);
      const read = await Promise.all(added.map(readFile));
      setFiles((current) => [...current, ...read].slice(0, MAX_ATTACHMENTS));
    });
  };
  const latestAdd = useRef(add);
  latestAdd.current = add;
  useEffect(() => {
    const onDrag = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      if (event.type === "drop" && isInFront(field.current)) latestAdd.current(event.dataTransfer.files);
    };
    addEventListener("dragover", onDrag);
    addEventListener("drop", onDrag);
    return () => {
      removeEventListener("dragover", onDrag);
      removeEventListener("drop", onDrag);
    };
  }, []);
  const remove = (id: string) => setFiles((current) => current.filter((file) => file.id !== id));
  const removeAll = (sent: PendingFile[]) => setFiles((current) => current.filter((file) => !sent.includes(file)));
  return { files, add, remove, removeAll };
}
