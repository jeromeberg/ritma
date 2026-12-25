import { useCallback, useEffect, useMemo, useState } from "react";
import { applyTheme, type Theme } from "../../common/view/applyTheme.ts";
import { PLUS } from "../../common/view/drawings.ts";
import type { HostContext, HostEvents } from "../../common/view/host.ts";
import { Icon } from "../../common/view/Icon.tsx";
import { Message } from "../../common/view/Message.tsx";
import { messageOf } from "../../common/view/useAction.ts";
import { useLoaded } from "../../common/view/useLoaded.ts";
import { useToast } from "../../common/view/useToast.tsx";
import type { EventContent, EventEntry } from "../shared/protocol.ts";
import type { Api, Range } from "./api.ts";
import { CalendarDialog } from "./CalendarDialog.tsx";
import { CalendarList } from "./CalendarList.tsx";
import { ConnectDialog } from "./ConnectDialog.tsx";
import { CALENDAR } from "./drawings.ts";
import { EventDialog } from "./EventDialog.tsx";
import { EventGrid, type Move } from "./EventGrid.tsx";
import { MoveDialog } from "./MoveDialog.tsx";

type Props = { api: Api; context: HostContext; listen: (events: HostEvents) => void };
type Times = Pick<EventContent, "start" | "end" | "isAllDay">;
type Open =
  | { kind: "event"; event: EventEntry }
  | { kind: "new"; times: Times }
  | { kind: "move"; move: Move }
  | { kind: "calendar"; id?: string }
  | { kind: "connect" };

const REFRESH_MS = 2 * 60_000;

export function App({ api, context, listen }: Props) {
  const [theme, setTheme] = useState<Theme>(context.theme ?? "light");
  const [changes, setChanges] = useState(0);
  const [eventChanges, setEventChanges] = useState(0);
  const [range, setRange] = useState<Range>();
  const [open, setOpen] = useState<Open>();
  const [isListShown, setIsListShown] = useState(false);
  const { toast, say } = useToast();
  const { data: overview, error, reload } = useLoaded(api.overview, "overview", changes, api.recallOverview);
  const { data: agents = [] } = useLoaded(api.host.agents, "agents", 0);
  const loadEvents = async () => (range ? api.events(range) : { events: [], problems: [] });
  const { data: list, error: eventError } = useLoaded(
    loadEvents,
    JSON.stringify(range ?? null),
    changes + eventChanges,
    async () => (range ? api.recallEvents(range) : null),
  );
  const refresh = useCallback(() => setChanges((count) => count + 1), []);

  useEffect(() => applyTheme(theme), [theme]);
  useEffect(() => {
    listen({ onContext: ({ theme }) => theme && setTheme(theme), onChanged: refresh, onOpenFile: () => undefined });
    const refreshing = setInterval(
      () => document.visibilityState === "visible" && setEventChanges((count) => count + 1),
      REFRESH_MS,
    );
    return () => clearInterval(refreshing);
  }, [listen]);

  const calendars = overview?.calendars ?? [];
  const colors = useMemo(() => new Map(calendars.map(({ id, color }) => [id, color])), [overview]);
  const close = () => setOpen(undefined);
  const closeAndRefresh = () => {
    close();
    refresh();
  };
  const move = (moved: Move) => {
    if (moved.event.repeat) return setOpen({ kind: "move", move: moved });
    api
      .changeEvent(moved.event.id, "all", moved.times)
      .then(refresh)
      .catch((error) => {
        moved.revert();
        say(messageOf(error));
      });
  };
  const toggle = (id: string, isHidden: boolean) =>
    void api
      .showCalendar(id, isHidden)
      .then(refresh)
      .catch((error) => say(messageOf(error)));

  if (!overview)
    return (
      <main className="ui controls page">
        {error ? (
          <Message text={error} action={{ label: "Try again", run: reload }} />
        ) : (
          <p className="hint">Loading</p>
        )}
      </main>
    );

  const problems = [...new Set([...(eventError ? [eventError] : []), ...(list?.problems ?? [])])];
  const dialogs = (
    <>
      {open?.kind === "event" && (
        <EventDialog
          key={open.event.id}
          api={api}
          calendars={calendars}
          event={open.event}
          onDone={closeAndRefresh}
          onClose={close}
        />
      )}
      {open?.kind === "new" && (
        <EventDialog api={api} calendars={calendars} times={open.times} onDone={closeAndRefresh} onClose={close} />
      )}
      {open?.kind === "move" && <MoveDialog api={api} move={open.move} onDone={closeAndRefresh} onClose={close} />}
      {open?.kind === "calendar" && (
        <CalendarDialog
          key={open.id}
          api={api}
          agents={agents}
          calendar={calendars.find(({ id }) => id === open.id)}
          count={calendars.length}
          onDone={closeAndRefresh}
          onClose={close}
        />
      )}
      {open?.kind === "connect" && <ConnectDialog api={api} onDone={closeAndRefresh} onClose={close} />}
      {toast}
    </>
  );

  if (calendars.length === 0 && overview.accounts.length === 0)
    return (
      <main className="ui controls page">
        <h1>Calendar</h1>
        <div className="empty">
          <Icon drawing={CALENDAR} />
          <h2>No calendar yet</h2>
          <p>Keep a calendar here, or connect iCloud. You choose which agents may see and change each one.</p>
          <div className="choices">
            <button type="button" className="primary" onClick={() => setOpen({ kind: "calendar" })}>
              <Icon drawing={PLUS} />
              New calendar
            </button>
            <button type="button" onClick={() => setOpen({ kind: "connect" })}>
              Connect iCloud
            </button>
          </div>
        </div>
        {dialogs}
      </main>
    );

  return (
    <main className="ui controls calendar" data-list={isListShown}>
      <CalendarList
        overview={overview}
        onToggle={toggle}
        onSettings={(id) => setOpen({ kind: "calendar", id })}
        onNew={() => setOpen({ kind: "calendar" })}
        onConnect={() => setOpen({ kind: "connect" })}
        onDisconnect={(id) =>
          void api
            .disconnect(id)
            .then(refresh)
            .catch((error) => say(messageOf(error)))
        }
        onClose={() => setIsListShown(false)}
      />
      <section className="grid" aria-label="Events">
        {problems.map((problem) => (
          <Message key={problem} text={problem} action={{ label: "Try again", run: refresh }} />
        ))}
        <EventGrid
          events={list?.events ?? []}
          colors={colors}
          theme={theme}
          locale={context.locale}
          canAdd={calendars.length > 0}
          onRange={setRange}
          onAdd={(times) => setOpen({ kind: "new", times })}
          onOpen={(event) => setOpen({ kind: "event", event })}
          onMove={move}
          onShowList={() => setIsListShown(true)}
        />
      </section>
      {dialogs}
    </main>
  );
}
