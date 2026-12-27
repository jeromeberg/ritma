import { useLayoutEffect, useState } from "react";
import type { FilePreview, SavedFile } from "../../shared/files.ts";
import { api } from "../api.ts";
import { confirmLeaving, useUnsavedChanges } from "../unsavedChanges.ts";
import { useAction } from "../useAction.ts";
import { useLoaded } from "../useLoaded.ts";

export type LoadedText = { text: string };
type Props = { agentId: string; path: string; version: unknown; onSaved: (saved: SavedFile) => void };

export function useFileDraft({ agentId, path, version, onSaved }: Props) {
  const [opened, setOpened] = useState<FilePreview>();
  const [loadedText, setLoadedText] = useState<LoadedText>({ text: "" });
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const { busy, error, run } = useAction();
  const isChanged = opened !== undefined && opened.text !== null && text !== opened.text;
  useUnsavedChanges(isChanged, "panel");

  const show = (file: FilePreview) => {
    const latest = file.text ?? "";
    setOpened(file);
    if (latest === text) return;
    setText(latest);
    setLoadedText({ text: latest });
    setNote("");
  };
  const { data, error: loadError } = useLoaded(
    async () => ({ file: await api.previewFile(agentId, path), replaces: opened }),
    `${version}/${isChanged}`,
  );
  useLayoutEffect(() => {
    if (data && !isChanged && data.replaces === opened) show(data.file);
  }, [data]);

  const change = (edited: string) => {
    setText(edited);
    setNote("");
  };
  const save = () =>
    run(async () => {
      if (!isChanged || !opened.fingerprint) return;
      const saved = await api.replaceFile(agentId, path, opened.fingerprint, text);
      setOpened({ ...opened, text, fingerprint: saved.fingerprint, size: saved.size });
      setNote("Saved");
      onSaved(saved);
    });
  const reload = () => run(async () => show(await api.previewFile(agentId, path)));
  return {
    opened,
    loadedText,
    text,
    isChanged,
    busy,
    error: error || loadError,
    note,
    change,
    save: () => !busy && void save(),
    reload: () => confirmLeaving("panel") && void reload(),
  };
}

export type FileDraft = ReturnType<typeof useFileDraft>;
