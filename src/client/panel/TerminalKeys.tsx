import type { Terminal } from "@xterm/xterm";
import type { ReactNode } from "react";

type KeyProps = { label: string; pressed?: boolean; onPress: () => void; children: ReactNode };

function Key({ label, pressed, onPress, children }: KeyProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onPress}
      className="min-h-11 min-w-10 flex-1 rounded-lg bg-sunken px-2 font-medium aria-pressed:bg-tone-soft aria-pressed:text-tone"
    >
      {children}
    </button>
  );
}

const ARROWS = [
  ["Left", "D", "\u2190"],
  ["Up", "A", "\u2191"],
  ["Down", "B", "\u2193"],
  ["Right", "C", "\u2192"],
] as const;

type Props = { terminal: Terminal; holdsControl: boolean; onHoldControl: (holds: boolean) => void };

export function TerminalKeys({ terminal, holdsControl, onHoldControl }: Props) {
  const press = (data: string) => terminal.input(data);
  const pressArrow = (letter: string) => press(`\x1b${terminal.modes.applicationCursorKeysMode ? "O" : "["}${letter}`);
  const paste = async () => terminal.paste(await navigator.clipboard.readText().catch(() => ""));
  return (
    <div role="toolbar" aria-label="Terminal keys" className="hidden flex-wrap gap-1.5 pointer-coarse:flex">
      <Key label="Escape" onPress={() => press("\x1b")}>
        Esc
      </Key>
      <Key label="Tab" onPress={() => press("\t")}>
        Tab
      </Key>
      <Key label="Control for the next key" pressed={holdsControl} onPress={() => onHoldControl(!holdsControl)}>
        Ctrl
      </Key>
      {ARROWS.map(([label, letter, arrow]) => (
        <Key key={label} label={label} onPress={() => pressArrow(letter)}>
          {arrow}
        </Key>
      ))}
      {navigator.clipboard && (
        <Key label="Paste" onPress={() => void paste()}>
          Paste
        </Key>
      )}
    </div>
  );
}
