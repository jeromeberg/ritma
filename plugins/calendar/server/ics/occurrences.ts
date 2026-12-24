import ICAL from "ical.js";
import type { EventContent } from "../../shared/protocol.ts";
import { type CalendarFile, occurrenceKey } from "./calendarFile.ts";
import { readRepeat } from "./repeatRule.ts";
import { dateOf, shift, toInstant, writeTime } from "./times.ts";

export type Range = { from: string; to: string };
export type Occurrence = EventContent & { key: string | null; guests: number };
type Place = { start: ICAL.Time; end: ICAL.Time };

const MAX_STEPS = 100_000;
const CANCELLED = "CANCELLED";

const atMidnight = (date: string, zone: ICAL.Timezone) => {
  const { year, month, day } = ICAL.Time.fromDateString(date);
  return new ICAL.Time({ year, month, day, hour: 0, minute: 0, second: 0, isDate: false }, zone).toUnixTime() * 1000;
};

function comparisonsWith({ from, to }: Range, zone: ICAL.Timezone) {
  const first = atMidnight(from, zone);
  const last = atMidnight(to, zone);
  return {
    isBeforeEnd: (time: ICAL.Time) => (time.isDate ? dateOf(time) < to : toInstant(time, zone) < last),
    isAfterStart: ({ start, end }: Place) =>
      start.isDate
        ? dateOf(end) > from || dateOf(start) >= from
        : toInstant(end, zone) > first || toInstant(start, zone) >= first,
  };
}

export function placeOf({ startDate: start, endDate: end }: ICAL.Event): Place {
  return { start, end: end ?? start };
}

export function describeOccurrence(
  { master }: CalendarFile,
  event: ICAL.Event,
  place: Place,
  zone: ICAL.Timezone,
  key: string | null,
): Occurrence {
  return {
    key,
    title: event.summary ?? "",
    location: event.location ?? "",
    notes: event.description ?? "",
    start: writeTime(place.start, zone),
    end: writeTime(place.end, zone),
    isAllDay: place.start.isDate,
    repeat: master ? readRepeat(master, zone) : null,
    guests: event.attendees.length,
  };
}

export function* datesOf(master: ICAL.Event): Generator<ICAL.Time> {
  const iterator = master.iterator();
  for (let step = 0; step < MAX_STEPS; step += 1) {
    const next = iterator.next();
    if (!next) return;
    yield next;
  }
}

export const keyOf = (override: ICAL.Event, { master }: CalendarFile) =>
  occurrenceKey(override.recurrenceId, master ?? override);

export function occurrencesIn(file: CalendarFile, range: Range, zone: ICAL.Timezone): Occurrence[] {
  const { master, overrides } = file;
  const { isBeforeEnd, isAfterStart } = comparisonsWith(range, zone);
  const isInRange = (place: Place) => isBeforeEnd(place.start) && isAfterStart(place);
  const changed = new Map(overrides.map((override) => [keyOf(override, file), override]));
  const found = [...changed]
    .filter(
      ([, override]) =>
        override.component.getFirstPropertyValue("status") !== CANCELLED && isInRange(placeOf(override)),
    )
    .map(([key, override]) => describeOccurrence(file, override, placeOf(override), zone, key));
  if (!master) return found;

  const place = placeOf(master);
  if (!master.isRecurring()) return isInRange(place) ? [describeOccurrence(file, master, place, zone, null)] : [];
  const length = place.end.subtractDate(place.start);
  for (const start of datesOf(master)) {
    if (!isBeforeEnd(start)) break;
    const key = occurrenceKey(start, master);
    const occurrence = { start, end: shift(start, length) };
    if (!changed.has(key) && isInRange(occurrence)) found.push(describeOccurrence(file, master, occurrence, zone, key));
  }
  return found;
}

export function findOccurrence(
  file: CalendarFile,
  key: string | null,
  zone: ICAL.Timezone,
): Occurrence & { place: Place } {
  const { master, overrides } = file;
  const override = overrides.find((each) => keyOf(each, file) === key);
  if (override)
    return { ...describeOccurrence(file, override, placeOf(override), zone, key), place: placeOf(override) };
  if (!master) throw new Error("This event is no longer in the calendar.");
  const place = placeOf(master);
  if (!master.isRecurring() || key === null) return { ...describeOccurrence(file, master, place, zone, null), place };
  const lastDate = `${key.slice(0, 4)}-${key.slice(4, 6)}-${key.slice(6, 8)}`;
  for (const start of datesOf(master)) {
    if (occurrenceKey(start, master) === key) {
      const occurrence = { start, end: shift(start, place.end.subtractDate(place.start)) };
      return { ...describeOccurrence(file, master, occurrence, zone, key), place: occurrence };
    }
    if (dateOf(start) > lastDate) break;
  }
  throw new Error("This event does not take place at this time any more. List the events again.");
}
