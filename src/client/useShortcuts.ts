import { useEffect, useRef } from "react";

export type Shortcuts = Record<string, () => void>;

function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

function shortcutOf({ key, metaKey, ctrlKey }: KeyboardEvent): string {
  return metaKey || ctrlKey ? `mod+${key.toLowerCase()}` : key;
}

export function useShortcuts(shortcuts: Shortcuts) {
  const latest = useRef(shortcuts);
  latest.current = shortcuts;
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (event.altKey || document.querySelector("dialog[open]")) return;
      if (event.key === "Escape" && isTyping(event.target)) return (event.target as HTMLElement).blur();
      const shortcut = shortcutOf(event);
      const isAllowed = shortcut.startsWith("mod+") || !isTyping(event.target);
      const action = isAllowed ? latest.current[shortcut] : undefined;
      if (!action) return;
      event.preventDefault();
      action();
    };
    addEventListener("keydown", handle);
    return () => removeEventListener("keydown", handle);
  }, []);
}
