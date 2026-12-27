import { type MouseEvent, type ReactNode, type SyntheticEvent, useEffect, useRef } from "react";
import { ResizableColumn } from "./ResizableColumn.tsx";

type Side = "left" | "right";
type Props = { side: Side; label: string; open: boolean; inline: boolean; onClose: () => void; children: ReactNode };

function ModalDrawer({ side, label, onClose, children }: Omit<Props, "open" | "inline">) {
  const element = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = element.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  const closeOnBackdrop = (event: MouseEvent) => {
    if (event.target === element.current) onClose();
  };
  const askToClose = (event: SyntheticEvent) => {
    event.preventDefault();
    onClose();
  };
  return (
    <dialog
      ref={element}
      aria-label={label}
      onClick={closeOnBackdrop}
      onCancel={askToClose}
      className={`fixed inset-y-0 m-0 h-dvh max-h-none max-w-[calc(100vw-2.5rem)] bg-chrome text-ink shadow-2xl ${side === "left" ? "right-auto left-0" : "right-0 left-auto"}`}
    >
      {children}
    </dialog>
  );
}

export function Drawer({ open, inline, children, ...modal }: Props) {
  if (inline && modal.side === "right") return <ResizableColumn label={modal.label}>{children}</ResizableColumn>;
  if (inline) return <div className="min-h-0 shrink-0">{children}</div>;
  return open ? <ModalDrawer {...modal}>{children}</ModalDrawer> : null;
}
