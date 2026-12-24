import { type ReactNode, useEffect, useState } from "react";
import { Button } from "../../ui/Button.tsx";
import { Dialog } from "../../ui/Dialog.tsx";

const READING_TIME = 800;

type Props = {
  title: string;
  lead: ReactNode;
  action: string;
  decide: (isAllowed: boolean) => void;
  children: ReactNode;
};

export function ConfirmDialog({ title, lead, action, decide, children }: Props) {
  const [canAllow, setCanAllow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setCanAllow(true), READING_TIME);
    return () => clearTimeout(timer);
  }, []);
  return (
    <Dialog title={title} onClose={() => decide(false)}>
      <div className="grid gap-4">
        <p className="wrap-anywhere">{lead}</p>
        <div className="max-h-[45dvh] overflow-y-auto rounded-xl bg-attention-soft p-4">{children}</div>
        <div className="flex justify-end gap-2">
          <Button data-autofocus onClick={() => decide(false)}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!canAllow} onClick={() => decide(true)}>
            {action}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
