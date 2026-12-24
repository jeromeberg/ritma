import { useState } from "react";
import { Dialog } from "../../common/view/Dialog.tsx";
import { useAction } from "../../common/view/useAction.ts";
import type { CalendarEntry, EventContent, EventEntry, Scope } from "../shared/protocol.ts";
import type { Api } from "./api.ts";
import { DeleteButton } from "./DeleteButton.tsx";
import { fromLocal, type LocalTimes, moveStart, toLocal } from "./localTime.ts";
import { RepeatFields } from "./RepeatFields.tsx";
import { ScopeField } from "./ScopeField.tsx";

type Times = Pick<EventContent, "start" | "end" | "isAllDay">;
type Props = { api: Api; calendars: CalendarEntry[]; onDone: () => void; onClose: () => void } & (
  { event: EventEntry; times?: undefined } | { event?: undefined; times: Times }
);

export function EventDialog({ api, calendars, event, times: givenTimes, onDone, onClose }: Props) {
  const [title, setTitle] = useState(event?.title ?? "");
  const [calendar, setCalendar] = useState(
    event?.calendar ?? (calendars.find(({ isHidden }) => !isHidden) ?? calendars[0]!).id,
  );
  const [times, setTimes] = useState<LocalTimes>(() => toLocal(event ?? givenTimes!));
  const [location, setLocation] = useState(event?.location ?? "");
  const [notes, setNotes] = useState(event?.notes ?? "");
  const [repeat, setRepeat] = useState(event?.repeat ?? null);
  const [scope, setScope] = useState<Scope>(event?.repeat ? "this" : "all");
  const { isBusy, error, run } = useAction();
  const { isAllDay } = times;
  const hasGuests = (event?.guests ?? 0) > 0;
  const show = (time: string) => (isAllDay ? time.slice(0, 10) : time);
  const read = (value: string, previous: string) => (isAllDay && value ? `${value}${previous.slice(10)}` : value);

  const save = () =>
    run(async () => {
      const content: EventContent = { title, location, notes, ...fromLocal(times), repeat };
      if (event) await api.changeEvent(event.id, scope, content);
      else await api.createEvent(calendar, content);
      onDone();
    });
  const remove = () =>
    run(async () => {
      await api.deleteEvent(event!.id, scope);
      onDone();
    });
  return (
    <Dialog
      title={event ? "Event" : "New event"}
      confirmLabel={event ? "Save" : "Add"}
      error={error}
      isBusy={isBusy}
      onConfirm={hasGuests ? undefined : save}
      onClose={onClose}
      aside={
        event &&
        !hasGuests && (
          <DeleteButton
            key={scope}
            label="Delete"
            question={
              event.repeat ? (scope === "all" ? "Delete all dates?" : "Delete this date?") : "Delete this event?"
            }
            isBusy={isBusy}
            onDelete={remove}
          />
        )
      }
    >
      {hasGuests && (
        <p className="hint">
          This event has guests. Change it in your calendar app, because the guests may get a message about it.
        </p>
      )}
      <fieldset className="fields" disabled={hasGuests}>
        {event?.repeat && !hasGuests && <ScopeField scope={scope} onChange={setScope} />}
        <label>
          Title
          <input value={title} maxLength={500} onChange={(event) => setTitle(event.target.value)} />
        </label>
        <label className="choice">
          <input
            type="checkbox"
            checked={isAllDay}
            onChange={(event) => setTimes({ ...times, isAllDay: event.target.checked })}
          />
          Whole day
        </label>
        <div className="pair">
          <label>
            Start
            <input
              type={isAllDay ? "date" : "datetime-local"}
              value={show(times.start)}
              onChange={(event) => setTimes(moveStart(times, read(event.target.value, times.start)))}
            />
          </label>
          <label>
            {isAllDay ? "Last day" : "End"}
            <input
              type={isAllDay ? "date" : "datetime-local"}
              value={show(times.end)}
              onChange={(event) => setTimes({ ...times, end: read(event.target.value, times.end) })}
            />
          </label>
        </div>
        {scope === "all" && <RepeatFields repeat={repeat} start={times.start} onChange={setRepeat} />}
        {!event && calendars.length > 1 && (
          <label>
            Calendar
            <select value={calendar} onChange={(event) => setCalendar(event.target.value)}>
              {calendars.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Place
          <input value={location} maxLength={1_000} onChange={(event) => setLocation(event.target.value)} />
        </label>
        <label>
          Notes
          <textarea rows={3} value={notes} maxLength={20_000} onChange={(event) => setNotes(event.target.value)} />
        </label>
      </fieldset>
    </Dialog>
  );
}
