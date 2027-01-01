import { Dialog } from "./ui/Dialog.tsx";

const KEYS = [
  ["[ and ]", "previous and next agent"],
  ["/", "write a message or a command"],
  ["Cmd+K or Ctrl+K", "search, also while you write"],
  ["q", "quick chat"],
  ["n", "new thread"],
  ["i", "inspector or conversation"],
  ["d", "agent details"],
  ["k", "board"],
  ["a", "inbox"],
  ["b", "bookmarks"],
  ["r", "routines"],
  ["p", "plugins"],
  ["c", "connectors"],
  ["g", "general settings"],
  ["Esc", "leave a text field, close a drawer"],
  ["?", "show this list"],
] as const;

export function Help({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="Keyboard shortcuts" onClose={onClose}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2">
        {KEYS.map(([key, meaning]) => (
          <div key={key} className="contents">
            <dt>
              <kbd className="rounded-md border border-line bg-sunken px-1.5 py-0.5">{key}</kbd>
            </dt>
            <dd>{meaning}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}
