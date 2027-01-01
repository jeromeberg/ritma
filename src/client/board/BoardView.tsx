import type { AppState } from "../../shared/types.ts";
import { useStored } from "../shell/useStored.ts";
import { Button } from "../ui/Button.tsx";
import { Switch } from "../ui/Switch.tsx";
import { INBOX_LINK } from "../useLocation.ts";
import { AgentFilter } from "./AgentFilter.tsx";
import { BoardColumn } from "./BoardColumn.tsx";
import { boardCards, type BoardColumnId, countInboxBeyond } from "./boardCards.ts";

const COLUMNS: { id: BoardColumnId; label: string }[] = [
  { id: "needsYou", label: "Needs you" },
  { id: "todo", label: "To do" },
  { id: "doing", label: "Doing" },
  { id: "done", label: "Done" },
];

function InboxNote({ count }: { count: number }) {
  return (
    <a href={INBOX_LINK} className="text-tone hover:underline">
      {count} other {count === 1 ? "item" : "items"} in the Inbox
    </a>
  );
}

export function BoardView({ state, onNewThread }: { state: AppState; onNewThread: () => void }) {
  const [savedHidden, setHiddenAgents] = useStored<string[]>("board-hidden-agents", []);
  const [showsRoutines, setShowsRoutines] = useStored("board-routines", true);
  const hiddenAgents = savedHidden.filter((hidden) => state.agents.some(({ id }) => id === hidden));
  const cards = boardCards(state.threads, { hiddenAgents, showsRoutines });
  const otherItems = countInboxBeyond(state, cards.needsYou);
  return (
    <main className="flex min-h-0 flex-1 flex-col max-md:overflow-y-auto">
      <header className="flex shrink-0 flex-wrap items-center gap-3 px-6 pt-6 pb-4 max-md:px-4">
        <h1 className="mr-auto text-xl tracking-tight">Board</h1>
        <div className="flex items-center gap-2">
          <span aria-hidden="true">Show routines</span>
          <Switch label="Show routines" checked={showsRoutines} onChange={setShowsRoutines} />
        </div>
        <AgentFilter agents={state.agents} hidden={hiddenAgents} onChange={setHiddenAgents} />
        <Button variant="primary" icon="plus" onClick={onNewThread}>
          New thread
        </Button>
      </header>
      <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto px-6 pb-6 max-md:flex-none max-md:flex-col max-md:px-4">
        {COLUMNS.map(({ id, label }) => (
          <BoardColumn
            key={id}
            label={label}
            threads={cards[id]}
            agents={state.agents}
            note={id === "needsYou" && otherItems > 0 && <InboxNote count={otherItems} />}
          />
        ))}
      </div>
    </main>
  );
}
