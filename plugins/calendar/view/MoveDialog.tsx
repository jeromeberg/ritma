import { useState } from "react";
import { Dialog } from "../../common/view/Dialog.tsx";
import { useAction } from "../../common/view/useAction.ts";
import type { Scope } from "../shared/protocol.ts";
import type { Api } from "./api.ts";
import type { Move } from "./EventGrid.tsx";
import { ScopeField } from "./ScopeField.tsx";

type Props = { api: Api; move: Move; onDone: () => void; onClose: () => void };

export function MoveDialog({ api, move: { event, times, revert }, onDone, onClose }: Props) {
  const [scope, setScope] = useState<Scope>("this");
  const { isBusy, error, run } = useAction();
  const save = () =>
    run(async () => {
      await api.changeEvent(event.id, scope, times);
      onDone();
    });
  const cancel = () => {
    revert();
    onClose();
  };
  return (
    <Dialog
      title={`Move ${event.title}`}
      confirmLabel="Move"
      error={error}
      isBusy={isBusy}
      onConfirm={save}
      onClose={cancel}
    >
      <ScopeField scope={scope} onChange={setScope} />
    </Dialog>
  );
}
