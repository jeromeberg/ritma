import { type RefObject, useEffect } from "react";

export function useDismiss(element: RefObject<HTMLElement | null>, open: boolean, onDismiss: () => void) {
  useEffect(() => {
    if (!open) return;
    const onPointerDown = ({ target }: PointerEvent) => {
      if (!element.current?.contains(target as Node)) onDismiss();
    };
    const onKeyDown = ({ key }: KeyboardEvent) => {
      if (key === "Escape") onDismiss();
    };
    addEventListener("pointerdown", onPointerDown);
    addEventListener("keydown", onKeyDown);
    return () => {
      removeEventListener("pointerdown", onPointerDown);
      removeEventListener("keydown", onKeyDown);
    };
  });
}
