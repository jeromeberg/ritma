import { type FormEvent, useEffect, useState } from "react";
import { api } from "../api.ts";
import { Button } from "../ui/Button.tsx";
import { Input } from "../ui/Field.tsx";
import { EmptyNote, ErrorNote, LoadingNote } from "../ui/Notes.tsx";
import { useAction } from "../useAction.ts";
import { MemoryEntry } from "./MemoryEntry.tsx";
import { parseMemory, removeLine, replaceLine } from "./memoryLines.ts";

function NewEntry({ busy, onAdd }: { busy: boolean; onAdd: (text: string) => Promise<boolean> }) {
  const [text, setText] = useState("");
  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (await onAdd(text)) setText("");
  };
  return (
    <form onSubmit={add} className="flex gap-2">
      <Input
        aria-label="Something to remember"
        placeholder="Something the agent should always know"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <Button type="submit" variant="primary" disabled={busy || !text.trim()}>
        Remember
      </Button>
    </form>
  );
}

export function MemoryList({ agentId, revision }: { agentId: string; revision: number }) {
  const [memory, setMemory] = useState<string>();
  const [editing, setEditing] = useState<number>();
  const { busy, error, run } = useAction();
  const load = async () => setMemory((await api.files(agentId))["memory.md"]);
  useEffect(() => {
    if (editing === undefined) void run(load);
  }, [agentId, revision, editing === undefined]);

  const store = (text: string) =>
    run(async () => {
      await api.saveFile(agentId, "memory.md", memory ?? "", text);
      setMemory(text);
      setEditing(undefined);
    });
  const add = (text: string) =>
    run(async () => {
      await api.remember(agentId, text);
      await load();
    });

  if (memory === undefined) return <LoadingNote error={error} />;
  const lines = parseMemory(memory);
  return (
    <div className="grid gap-4">
      <NewEntry busy={busy || editing !== undefined} onAdd={add} />
      <ErrorNote>{error}</ErrorNote>
      {lines.length === 0 && (
        <EmptyNote>
          Nothing yet. The agent adds lasting facts and preferences here by itself, and you can add your own.
        </EmptyNote>
      )}
      <ul className="grid gap-0.5">
        {lines.map((line) => (
          <MemoryEntry
            key={`${line.index}:${line.text}`}
            line={line}
            busy={busy || (editing !== undefined && editing !== line.index)}
            editing={editing === line.index}
            onEdit={(open) => setEditing(open ? line.index : undefined)}
            onSave={(text) => void store(replaceLine(memory, line, text))}
            onRemove={() => void store(removeLine(memory, line))}
          />
        ))}
      </ul>
    </div>
  );
}
