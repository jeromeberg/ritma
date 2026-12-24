import { type KeyboardEvent, type ReactNode, useEffect, useRef } from "react";

type Props = {
  title: string;
  confirmLabel?: string;
  isDangerous?: boolean;
  error?: string;
  isBusy: boolean;
  onConfirm?: () => void;
  onClose: () => void;
  aside?: ReactNode;
  children: ReactNode;
};

export function Dialog({
  title,
  confirmLabel,
  isDangerous,
  error,
  isBusy,
  onConfirm,
  onClose,
  aside,
  children,
}: Props) {
  const element = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = element.current;
    dialog?.showModal();
    dialog?.querySelector("input")?.select();
    return () => dialog?.close();
  }, []);
  const confirmWithEnter = (event: KeyboardEvent) => {
    if (event.key === "Enter" && event.target instanceof HTMLInputElement && !isBusy) onConfirm?.();
  };
  return (
    <dialog
      ref={element}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={confirmWithEnter}
    >
      <div className="content">
        <h2>{title}</h2>
        {children}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <footer>
          {aside}
          <button type="button" className="quiet" onClick={onClose}>
            {onConfirm ? "Cancel" : "Close"}
          </button>
          {onConfirm && (
            <button
              type="button"
              className={isDangerous ? "destructive" : "primary"}
              disabled={isBusy}
              onClick={onConfirm}
            >
              {confirmLabel}
            </button>
          )}
        </footer>
      </div>
    </dialog>
  );
}
