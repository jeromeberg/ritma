const frontDialog = () => [...document.querySelectorAll("dialog[open]")].at(-1) ?? null;

export const isInFront = (element: Element | null) => element !== null && element.closest("dialog") === frontDialog();

export function focusComposer() {
  [...document.querySelectorAll<HTMLElement>("[data-composer]")].find(isInFront)?.focus();
}
