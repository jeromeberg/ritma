import { type FormEvent, type KeyboardEvent, useState } from "react";
import { isSubmitKey } from "../submitKey.ts";
import { Markdown } from "../Markdown.tsx";
import { Button, IconButton } from "../ui/Button.tsx";
import { TextArea } from "../ui/Field.tsx";
import type { MemoryLine } from "./memoryLines.ts";

type Props = {
  line: MemoryLine;
  busy: boolean;
  editing: boolean;
  onEdit: (editing: boolean) => void;
  onSave: (text: string) => void;
  onRemove: () => void;
};

function EntryForm({ line, busy, onEdit, onSave }: Pick<Props, "line" | "busy" | "onEdit" | "onSave">) {
  const [text, setText] = useState(line.text);
  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (text.trim()) onSave(text);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") onEdit(false);
    if (!isSubmitKey(event)) return;
    event.preventDefault();
    submit();
  };
  return (
    <form onSubmit={submit} className="grid w-full gap-2 py-1">
      <TextArea
        autoFocus
        aria-label="Memory entry"
        rows={2}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
      />
      <span className="flex justify-end gap-2">
        <Button variant="quiet" onClick={() => onEdit(false)}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={busy || !text.trim() || text === line.text}>
          Save
        </Button>
      </span>
    </form>
  );
}

export function MemoryEntry(props: Props) {
  const { line, busy, editing, onEdit, onRemove } = props;
  if (editing)
    return (
      <li>
        <EntryForm {...props} />
      </li>
    );
  return (
    <li className="group flex items-start gap-2 rounded-lg py-1.5 pr-1 pl-3 hover:bg-sunken focus-within:bg-sunken">
      <div className="min-w-0 max-w-prose flex-1 py-1 wrap-anywhere">
        {line.kind === "heading" ? <h3>{line.text}</h3> : <Markdown text={line.text} />}
      </div>
      <span className="flex opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
        <IconButton icon="edit" label={`Edit: ${line.text}`} disabled={busy} onClick={() => onEdit(true)} />
        <IconButton icon="trash" label={`Forget: ${line.text}`} disabled={busy} onClick={onRemove} />
      </span>
    </li>
  );
}
