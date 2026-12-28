import {
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type SyntheticEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { isEnterKey } from "../submitKey.ts";
import { IconButton } from "./Button.tsx";
import { Icon } from "./Icon.tsx";
import { InlineError } from "./Notes.tsx";
import { useModal } from "./useModal.ts";

export type FinderItem = { key: string };
export type FinderGroup<Item extends FinderItem> = { title: string; items: Item[] };

type Props<Item extends FinderItem> = {
  label: string;
  placeholder: string;
  maxLength?: number;
  query: string;
  onQuery: (query: string) => void;
  groups: FinderGroup<Item>[];
  initialKey?: string;
  isWaiting?: boolean;
  error?: string;
  canEnter?: (item: Item) => boolean;
  colorOf?: (item: Item) => string | undefined;
  onChoose: (item: Item) => void;
  onClose: () => void;
  children: (item: Item) => ReactNode;
};

const STEPS: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };

function FinderRow({
  id,
  color,
  selected,
  onChoose,
  children,
}: {
  id: string;
  color: string | undefined;
  selected: boolean;
  onChoose: () => void;
  children: ReactNode;
}) {
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (selected) element.current?.scrollIntoView({ block: "nearest" });
  }, [selected]);
  return (
    <div
      id={id}
      role="option"
      aria-selected={selected}
      data-color={color}
      ref={element}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onChoose}
      className="flex cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-sunken aria-selected:bg-tone-soft max-md:min-h-11"
    >
      {children}
    </div>
  );
}

function useSelection<Item extends FinderItem>(items: Item[], initialKey: string) {
  const [selectedKey, setSelectedKey] = useState(initialKey);
  const index = Math.max(
    0,
    items.findIndex(({ key }) => key === selectedKey),
  );
  const move = (step: number) => setSelectedKey(items[(index + step + items.length) % items.length]?.key ?? "");
  return { selected: items[index], move, reset: () => setSelectedKey("") };
}

export function FinderDialog<Item extends FinderItem>({
  label,
  placeholder,
  maxLength,
  query,
  onQuery,
  groups,
  initialKey = "",
  isWaiting = false,
  error = "",
  canEnter = () => true,
  colorOf = () => undefined,
  onChoose,
  onClose,
  children,
}: Props<Item>) {
  const element = useModal();
  const listId = useId();
  const shownGroups = groups.filter(({ items }) => items.length > 0);
  const { selected, move, reset } = useSelection(
    shownGroups.flatMap(({ items }) => items),
    initialKey,
  );
  const isEmpty = shownGroups.length === 0 && !isWaiting && !error;

  const cancel = (event: SyntheticEvent) => {
    event.stopPropagation();
    event.preventDefault();
    onClose();
  };
  const closeOnBackdrop = (event: MouseEvent) => {
    if (event.target === element.current) onClose();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = STEPS[event.key];
    if (step === undefined && !isEnterKey(event)) return;
    event.preventDefault();
    if (step !== undefined) move(step);
    else if (selected && canEnter(selected)) onChoose(selected);
  };

  return (
    <dialog
      ref={element}
      aria-label={label}
      onCancel={cancel}
      onClick={closeOnBackdrop}
      onKeyDown={(event) => event.stopPropagation()}
      className="mt-[min(12dvh,6rem)] w-[min(40rem,calc(100vw-1.5rem))] rounded-2xl border border-line bg-sheet shadow-2xl"
    >
      <div className="flex max-h-[76dvh] flex-col">
        <div className="flex shrink-0 items-center gap-3 px-4 py-2.5">
          <Icon name="search" className="size-5 text-muted" />
          <input
            data-autofocus
            type="text"
            role="combobox"
            aria-label={placeholder}
            aria-autocomplete="list"
            aria-expanded={shownGroups.length > 0}
            aria-controls={listId}
            aria-activedescendant={selected?.key}
            autoComplete="off"
            spellCheck={false}
            maxLength={maxLength}
            placeholder={placeholder}
            value={query}
            onChange={(event) => {
              onQuery(event.target.value);
              reset();
            }}
            onKeyDown={onKeyDown}
            className="min-w-0 flex-1 bg-transparent py-1.5 text-base outline-none placeholder:text-muted"
          />
          <IconButton icon="close" label="Close" onClick={onClose} />
        </div>
        <div className="min-h-0 overflow-y-auto border-t border-line p-2">
          <div id={listId} role="listbox" aria-label="Results" aria-busy={isWaiting} className="grid gap-2">
            {shownGroups.map(({ title, items }) => (
              <div key={title} role="group" aria-label={title} className="grid grid-cols-1">
                <p aria-hidden="true" className="px-2 py-1 text-xs font-medium text-muted empty:hidden">
                  {title}
                </p>
                {items.map((item) => (
                  <FinderRow
                    key={item.key}
                    id={item.key}
                    color={colorOf(item)}
                    selected={item === selected}
                    onChoose={() => onChoose(item)}
                  >
                    {children(item)}
                  </FinderRow>
                ))}
              </div>
            ))}
          </div>
          <InlineError className="px-2 py-1.5">{error}</InlineError>
          <p role="status" className="px-2 py-1.5 text-muted empty:hidden">
            {isEmpty && "Nothing found."}
          </p>
        </div>
      </div>
    </dialog>
  );
}
