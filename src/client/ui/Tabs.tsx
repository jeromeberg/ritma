import type { AgentIcon } from "../../shared/agents.ts";
import { Drawing } from "../Avatar.tsx";
import { Icon, type IconName } from "./Icon.tsx";

export type Tab = { label: string; icon?: IconName; picture?: AgentIcon; count?: number };
type Props<Name extends string> = {
  label: string;
  tabs: Partial<Record<Name, Tab>>;
  selected: Name;
  onSelect: (name: Name) => void;
};

const MAX_LABELLED = 3;

export function Tabs<Name extends string>({ label, tabs, selected, onSelect }: Props<Name>) {
  const entries = Object.entries(tabs) as [Name, Tab][];
  const showsLabel = (name: Name) =>
    entries.length <= MAX_LABELLED || name === selected || !(tabs[name]?.icon || tabs[name]?.picture);
  return (
    <div role="tablist" aria-label={label} className="flex gap-0.5 overflow-x-auto [scrollbar-width:none]">
      {entries.map(([name, { label: text, icon, picture, count }]) => (
        <button
          key={name}
          type="button"
          role="tab"
          aria-selected={selected === name}
          aria-label={count ? `${text}, ${count}` : text}
          title={text}
          onClick={() => onSelect(name)}
          className="relative inline-flex min-w-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 font-medium whitespace-nowrap text-muted transition-colors hover:text-ink aria-selected:bg-tone-soft aria-selected:text-tone max-md:min-h-11 max-md:min-w-11"
        >
          {icon && <Icon name={icon} className="size-4.5" />}
          {picture && <Drawing icon={picture} className="size-4.5" />}
          {showsLabel(name) && text}
          {count ? (
            <span
              className={
                showsLabel(name)
                  ? "text-xs opacity-75"
                  : "absolute top-0 right-0.5 text-[0.65rem] leading-none font-semibold"
              }
            >
              {count}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}
