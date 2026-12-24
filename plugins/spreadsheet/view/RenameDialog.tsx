import { useState } from "react";
import type { Api } from "./api.ts";
import { Dialog } from "./Dialog.tsx";
import { useAction } from "./useAction.ts";

type Props = { api: Api; spreadsheet: { id: string; name: string }; onRenamed: (name: string) => void; onClose: () => void };

export function RenameDialog({ api, spreadsheet, onRenamed, onClose }: Props) {
  const [name, setName] = useState(spreadsheet.name);
  const { isBusy, error, run } = useAction();
  const rename = () => run(async () => {
    onRenamed((await api.rename(spreadsheet.id, name)).name);
    onClose();
  });
  return (
    <Dialog title="Rename spreadsheet" confirmLabel="Rename" isBusy={isBusy || name.trim() === ""} error={error} onConfirm={rename} onClose={onClose}>
      <label>
        Name
        <input value={name} maxLength={100} onChange={(event) => setName(event.target.value)} />
      </label>
    </Dialog>
  );
}
