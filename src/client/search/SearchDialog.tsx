import { type KeyboardEvent, type MouseEvent, type SyntheticEvent, useState } from "react";
import { MAX_SEARCH_LENGTH } from "../../shared/search.ts";
import type { AppState } from "../../shared/types.ts";
import { isSubmitKey } from "../submitKey.ts";
import { IconButton } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import { InlineError } from "../ui/Notes.tsx";
import { useModal } from "../ui/useModal.ts";
import { go } from "../useLocation.ts";
import { ResultRow } from "./ResultRow.tsx";
import { findAgents, findThreads, type Result, toMessageResult } from "./results.ts";
import { useServerSearch } from "./useServerSearch.ts";

type Props = { state: AppState; onClose: () => void };

const LIST_ID = "search-results";
const STEPS: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };

function useSearch(state: AppState) {
  const [query, setQuery] = useState("");
  const [selectedKey, setSelectedKey] = useState("");
  const { threads, messages, error, isWaiting } = useServerSearch(query);
  const groups = [
    { title: "Agents", results: findAgents(state, query) },
    { title: "Threads", results: findThreads(state, query, threads) },
    { title: "Messages", results: messages.map(toMessageResult) },
  ].filter(({ results }) => results.length > 0);
  const results = groups.flatMap((group) => group.results);
  const index = Math.max(
    0,
    results.findIndex(({ key }) => key === selectedKey),
  );
  const write = (text: string) => {
    setQuery(text);
    setSelectedKey("");
  };
  const move = (step: number) => setSelectedKey(results[(index + step + results.length) % results.length]?.key ?? "");
  return { query, write, groups, selected: results[index], move, error, isWaiting };
}

export function SearchDialog({ state, onClose }: Props) {
  const element = useModal();
  const { query, write, groups, selected, move, error, isWaiting } = useSearch(state);
  const isEmpty = groups.length === 0 && !isWaiting && !error;

  const open = ({ link }: Result) => {
    onClose();
    go(link);
  };
  const cancel = (event: SyntheticEvent) => {
    event.preventDefault();
    onClose();
  };
  const closeOnBackdrop = (event: MouseEvent) => {
    if (event.target === element.current) onClose();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = STEPS[event.key];
    if (step === undefined && !isSubmitKey(event)) return;
    event.preventDefault();
    if (step !== undefined) move(step);
    else if (selected && !(isWaiting && selected.type === "message")) open(selected);
  };

  return (
    <dialog
      ref={element}
      aria-label="Search"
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
            aria-label="Search agents, threads and messages"
            aria-autocomplete="list"
            aria-expanded={groups.length > 0}
            aria-controls={LIST_ID}
            aria-activedescendant={selected?.key}
            autoComplete="off"
            spellCheck={false}
            maxLength={MAX_SEARCH_LENGTH}
            placeholder="Search agents, threads and messages"
            value={query}
            onChange={(event) => write(event.target.value)}
            onKeyDown={onKeyDown}
            className="min-w-0 flex-1 bg-transparent py-1.5 text-base outline-none placeholder:text-muted"
          />
          <IconButton icon="close" label="Close" onClick={onClose} />
        </div>
        <div className="min-h-0 overflow-y-auto border-t border-line p-2">
          <div id={LIST_ID} role="listbox" aria-label="Results" aria-busy={isWaiting} className="grid gap-2">
            {groups.map(({ title, results }) => (
              <div key={title} role="group" aria-label={title} className="grid grid-cols-1">
                <p aria-hidden="true" className="px-2 py-1 text-xs font-medium text-muted">
                  {title}
                </p>
                {results.map((result) => (
                  <ResultRow
                    key={result.key}
                    result={result}
                    agent={state.agents.find(({ id }) => id === result.agentId)}
                    selected={result === selected}
                    onChoose={() => open(result)}
                  />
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
