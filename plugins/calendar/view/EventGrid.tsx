import FullCalendar, { type DatesSetInfo, type EventInput, useCalendarController } from "@fullcalendar/react";
import dayGrid from "@fullcalendar/react/daygrid";
import interaction from "@fullcalendar/react/interaction";
import listView from "@fullcalendar/react/list";
import classicTheme from "@fullcalendar/react/themes/classic";
import timeGrid from "@fullcalendar/react/timegrid";
import { useMemo, useState } from "react";
import type { Theme } from "../../common/view/applyTheme.ts";
import { BACK, PLUS } from "../../common/view/drawings.ts";
import { Icon } from "../../common/view/Icon.tsx";
import type { EventContent, EventEntry } from "../shared/protocol.ts";
import type { Range } from "./api.ts";
import { contrastOf } from "./contrast.ts";
import { NEXT } from "./drawings.ts";
import { localDate, movedTimes, nextHour } from "./localTime.ts";

type Times = Pick<EventContent, "start" | "end" | "isAllDay">;
export type Move = { event: EventEntry; times: Times; revert: () => void };
type Props = {
  events: EventEntry[];
  colors: Map<string, string>;
  theme: Theme;
  locale?: string;
  canAdd: boolean;
  onRange: (range: Range) => void;
  onAdd: (times: Times) => void;
  onOpen: (event: EventEntry) => void;
  onMove: (move: Move) => void;
  onShowList: () => void;
};

const PLUGINS = [classicTheme, dayGrid, timeGrid, listView, interaction];
const VIEWS = { dayGridMonth: "Month", timeGridWeek: "Week", timeGridDay: "Day", listMonth: "List" };
const NARROW = 700;
const MONDAY = 1;

function firstWeekday(locale: string | undefined): number {
  const { weekInfo, getWeekInfo } = new Intl.Locale(locale ?? "en-GB") as Intl.Locale & {
    weekInfo?: { firstDay: number };
    getWeekInfo?: () => { firstDay: number };
  };
  const info = getWeekInfo ? getWeekInfo.call(new Intl.Locale(locale ?? "en-GB")) : weekInfo;
  return (info?.firstDay ?? MONDAY) % 7;
}

export function EventGrid({
  events,
  colors,
  theme,
  locale,
  canAdd,
  onRange,
  onAdd,
  onOpen,
  onMove,
  onShowList,
}: Props) {
  const controller = useCalendarController();
  const [shown, setShown] = useState({ title: "", view: window.innerWidth < NARROW ? "listMonth" : "dayGridMonth" });
  const [initialView] = useState(shown.view);
  const inputs = useMemo(
    () =>
      events.map((event): EventInput => {
        const color = colors.get(event.calendar) ?? "#64748b";
        return {
          id: event.id,
          title: event.title || "No title",
          start: event.start,
          end: event.end,
          allDay: event.isAllDay,
          color,
          contrastColor: contrastOf(color),
          editable: event.guests === 0,
          extendedProps: { event },
        };
      }),
    [events, colors],
  );
  const datesSet = ({ start, end, view }: DatesSetInfo) => {
    setShown({ title: view.title, view: view.type });
    onRange({ from: localDate(start), to: localDate(end) });
  };
  const move = ({
    event,
    revert,
  }: {
    event: { extendedProps: Record<string, unknown> } & Parameters<typeof movedTimes>[0];
    revert: () => void;
  }) => onMove({ event: event.extendedProps.event as EventEntry, times: movedTimes(event), revert });
  return (
    <>
      <header className="bar">
        <button type="button" className="narrow-only" onClick={onShowList}>
          Calendars
        </button>
        <button type="button" onClick={() => controller.today()}>
          Today
        </button>
        <button type="button" className="quiet square" aria-label="Earlier" onClick={() => controller.prev()}>
          <Icon drawing={BACK} />
        </button>
        <button type="button" className="quiet square" aria-label="Later" onClick={() => controller.next()}>
          <Icon drawing={NEXT} />
        </button>
        <h1 aria-live="polite">{shown.title}</h1>
        <div className="views" role="group" aria-label="View">
          {Object.entries(VIEWS).map(([view, label]) => (
            <button
              key={view}
              type="button"
              aria-pressed={shown.view === view}
              onClick={() => controller.changeView(view)}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="primary"
          disabled={!canAdd}
          onClick={() => onAdd(nextHour(controller.getDate()))}
        >
          <Icon drawing={PLUS} />
          New event
        </button>
      </header>
      <div className="days">
        <FullCalendar
          plugins={PLUGINS}
          controller={controller}
          initialView={initialView}
          headerToolbar={false}
          height="100%"
          colorScheme={theme}
          locale={locale}
          firstDay={firstWeekday(locale)}
          events={inputs}
          datesSet={datesSet}
          dayMaxEvents
          nowIndicator
          scrollTime="07:00:00"
          noEventsText="No events"
          eventInteractive
          editable
          selectable={canAdd}
          selectMirror
          select={(info) => onAdd(movedTimes(info))}
          eventClick={({ event }) => onOpen(event.extendedProps.event as EventEntry)}
          eventDrop={move}
          eventResize={move}
        />
      </div>
    </>
  );
}
