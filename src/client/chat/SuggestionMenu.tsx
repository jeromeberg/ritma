export type Suggestion = { label: string; argument?: string | undefined; description: string; choose: () => void };

type Props = { id: string; suggestions: Suggestion[]; selected: number };

export const suggestionId = (menuId: string, index: number) => `${menuId}-${index}`;

export function SuggestionMenu({ id, suggestions, selected }: Props) {
  return (
    <ul
      id={id}
      role="listbox"
      aria-label="Suggestions"
      className="absolute inset-x-0 bottom-full z-10 mb-2 max-h-72 overflow-y-auto rounded-2xl border border-line bg-sheet p-1.5 shadow-xl"
    >
      {suggestions.map(({ label, argument, description, choose }, index) => (
        <li
          key={label}
          id={suggestionId(id, index)}
          role="option"
          aria-selected={index === selected}
          ref={(element) => {
            if (index === selected) element?.scrollIntoView({ block: "nearest" });
          }}
          onMouseDown={(event) => event.preventDefault()}
          onClick={choose}
          className="flex cursor-pointer flex-wrap items-baseline gap-x-2 rounded-lg px-2.5 py-1.5 hover:bg-sunken aria-selected:bg-tone-soft"
        >
          <span className="font-medium">{label}</span>
          {argument && <span className="text-muted italic">{argument}</span>}
          <span className="ml-auto text-xs text-muted">{description}</span>
        </li>
      ))}
    </ul>
  );
}
