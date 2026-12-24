import { useEffect } from "react";

const forms = new Set<symbol>();

export const confirmLeaving = () => forms.size === 0 || confirm("Leave without saving your changes?");

export function useUnsavedChanges(hasChanges: boolean) {
  useEffect(() => {
    if (!hasChanges) return;
    const form = Symbol();
    forms.add(form);
    return () => void forms.delete(form);
  }, [hasChanges]);
}

export function useLeaveGuard() {
  useEffect(() => {
    const onUnload = (event: BeforeUnloadEvent) => {
      if (forms.size > 0) event.preventDefault();
    };
    const onLink = (event: MouseEvent) => {
      if ((event.target as Element).closest?.("a[href^='#']") && !confirmLeaving()) event.preventDefault();
    };
    addEventListener("beforeunload", onUnload);
    addEventListener("click", onLink, true);
    return () => {
      removeEventListener("beforeunload", onUnload);
      removeEventListener("click", onLink, true);
    };
  }, []);
}
