import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { MORE } from "./drawings.ts";
import { Icon } from "./Icon.tsx";

export type MenuAction = { label: string; isDangerous?: boolean; run: () => void };

const STEPS: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };

export function Menu({ label, actions }: { label: string; actions: MenuAction[] }) {
  const [isOpen, setIsOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const items = () => [...(root.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];

  useEffect(() => {
    if (!isOpen) return;
    items()[0]?.focus();
    const closeOutside = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside, true);
    window.addEventListener("blur", closeOutside);
    return () => {
      document.removeEventListener("pointerdown", closeOutside, true);
      window.removeEventListener("blur", closeOutside);
    };
  }, [isOpen]);

  const close = () => {
    setIsOpen(false);
    trigger.current?.focus();
  };
  const moveFocus = (event: KeyboardEvent) => {
    if (event.key === "Escape") close();
    if (event.key === "Tab") setIsOpen(false);
    const step = STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    const all = items();
    all[(all.indexOf(document.activeElement as HTMLElement) + step + all.length) % all.length]?.focus();
  };

  return (
    <div className="menu" ref={root} onKeyDown={isOpen ? moveFocus : undefined}>
      <button
        ref={trigger}
        type="button"
        className="quiet square"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
      >
        <Icon drawing={MORE} />
      </button>
      {isOpen && (
        <div role="menu" aria-label={label} className="menu-items">
          {actions.map(({ label, isDangerous, run }) => (
            <button
              key={label}
              type="button"
              role="menuitem"
              tabIndex={-1}
              className={isDangerous ? "dangerous" : ""}
              onClick={() => {
                close();
                run();
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
