import { useEffect } from "react";

type Area = "page" | "panel";

const forms = new Map<symbol, Area>();

const hasUnsaved = (area?: Area) => (area ? [...forms.values()].includes(area) : forms.size > 0);

export const confirmLeaving = (area?: Area) => !hasUnsaved(area) || confirm("Leave without saving your changes?");

export function useUnsavedChanges(hasChanges: boolean, area: Area = "page") {
  useEffect(() => {
    if (!hasChanges) return;
    const form = Symbol();
    forms.set(form, area);
    return () => void forms.delete(form);
  }, [hasChanges, area]);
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
