import { Dialog } from "../../common/view/Dialog.tsx";
import { useAction } from "../../common/view/useAction.ts";
import type { Api } from "./api.ts";

type Props = { api: Api; spreadsheet: { id: string; name: string }; onDeleted: () => void; onClose: () => void };

export function DeleteDialog({ api, spreadsheet, onDeleted, onClose }: Props) {
  const { isBusy, error, run } = useAction();
  const remove = () =>
    run(async () => {
      await api.remove(spreadsheet.id);
      onDeleted();
      onClose();
    });
  return (
    <Dialog
      title="Delete spreadsheet"
      confirmLabel="Delete"
      isDangerous
      isBusy={isBusy}
      error={error}
      onConfirm={remove}
      onClose={onClose}
    >
      <p>Delete "{spreadsheet.name}" for you and all agents? This cannot be undone.</p>
    </Dialog>
  );
}
