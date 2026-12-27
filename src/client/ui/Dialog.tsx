import type { ReactNode, SyntheticEvent } from "react";
import { IconButton } from "./Button.tsx";
import { useModal } from "./useModal.ts";

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const element = useModal();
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
