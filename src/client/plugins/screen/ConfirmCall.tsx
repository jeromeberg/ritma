import { useEffect, useState } from "react";
import { Arguments } from "../../Arguments.tsx";
import { Button } from "../../ui/Button.tsx";
import { Dialog } from "../../ui/Dialog.tsx";
import type { PendingCall } from "./useCallConfirmation.ts";

const READING_TIME = 800;

export function ConfirmCall({ plugin, call: { name, values, decide }, onClosed }: { plugin: string; call: PendingCall; onClosed: () => void }) {
  const [canAllow, setCanAllow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setCanAllow(true), READING_TIME);
    return () => {
      clearTimeout(timer);
      setTimeout(onClosed);
    };
  }, []);
  return (
    <Dialog title={`Allow ${plugin} to do this?`} onClose={() => decide(false)}>
      <div className="grid gap-4">
        <p className="wrap-anywhere">Its page wants to use <code>{name}</code> with exactly these values.</p>
        <div className="max-h-[45dvh] overflow-y-auto rounded-xl bg-attention-soft p-4"><Arguments values={values} /></div>
        <div className="flex justify-end gap-2">
          <Button data-autofocus onClick={() => decide(false)}>Cancel</Button>
          <Button variant="primary" disabled={!canAllow} onClick={() => decide(true)}>Allow once</Button>
        </div>
      </div>
    </Dialog>
  );
}
