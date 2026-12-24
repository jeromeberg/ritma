import type { PluginSummary } from "../../shared/plugins.ts";
import { api } from "../api.ts";
import { IconButton } from "../ui/Button.tsx";
import { ConfirmButton } from "../ui/ConfirmButton.tsx";
import { ErrorNote } from "../ui/Notes.tsx";
import { useAction } from "../useAction.ts";

export function RemovedNote({ plugin: { id, name }, onClose }: { plugin: PluginSummary; onClose: () => void }) {
  const { busy, error, run } = useAction();
  const deleteData = async () => {
    if (await run(() => api.deletePluginData(id))) onClose();
  };
  return (
    <section role="status" className="grid gap-2 rounded-xl bg-sunken px-4 py-3">
      <div className="flex items-center gap-3">
        <p className="min-w-0 flex-1 wrap-anywhere">
          {name} was removed. Its data and keys are still saved and come back if you install it again.
        </p>
        <IconButton icon="close" label="Close this note" onClick={onClose} />
      </div>
      <div>
        <ConfirmButton
          icon="trash"
          label="Delete data"
          fullLabel={`Delete data of ${name}`}
          question={`Delete everything saved in ${name}? This cannot be undone.`}
          disabled={busy}
          onConfirm={() => void deleteData()}
        />
      </div>
      <ErrorNote>{error}</ErrorNote>
    </section>
  );
}
