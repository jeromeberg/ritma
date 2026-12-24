import { type ReactNode, type SyntheticEvent, useLayoutEffect, useRef } from "react";
import { IconButton } from "./Button.tsx";

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const element = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = element.current;
    dialog?.showModal();
    dialog?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => dialog?.close();
  }, []);
  const cancel = (event: SyntheticEvent) => {
    event.stopPropagation();
    event.preventDefault();
    onClose();
  };
  return (
    <dialog
      ref={element}
      aria-label={title}
      onCancel={cancel}
      onKeyDown={(event) => event.stopPropagation()}
      className="w-[min(36rem,calc(100vw-1.5rem))] max-h-[88dvh] overflow-y-auto rounded-2xl border border-line bg-sheet p-5 shadow-2xl"
    >
      <header className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-base">{title}</h2>
        <IconButton icon="close" label="Close" onClick={onClose} />
      </header>
      {children}
    </dialog>
  );
}
