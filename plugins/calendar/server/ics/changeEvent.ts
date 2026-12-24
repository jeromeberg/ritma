import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import ICAL from "ical.js";
import type { EventContent, Repeat, Scope } from "../../shared/protocol.ts";
import { type CalendarFile, eventOf, newFile, occurrenceKey, readFile, writeFile } from "./calendarFile.ts";
import { datesOf, findOccurrence, keyOf } from "./occurrences.ts";
import { daysUntilWeekday, shiftWeekdays, writeRepeat } from "./repeatRule.ts";
import { inZone, readTime, shift } from "./times.ts";

const REPEATING = ["rrule", "rdate", "exdate", "exrule"];
const SECONDS_PER_DAY = 86_400;

const now = () => ICAL.Time.fromJSDate(new Date(), true);
const startOfDay = (time: ICAL.Time) =>
  new ICAL.Time({ year: time.year, month: time.month, day: time.day, isDate: true }, ICAL.Timezone.localTimezone);
const daysBetween = (later: ICAL.Time, earlier: ICAL.Time) =>
  startOfDay(later).subtractDate(startOfDay(earlier)).toSeconds() / SECONDS_PER_DAY;

function setText({ component }: ICAL.Event, name: string, text: string): void {
  if (text) component.updatePropertyWithValue(name, text);
  else component.removeAllProperties(name);
}

function setTexts(event: ICAL.Event, { title, location, notes }: EventContent): void {
  setText(event, "summary", title);
  if (location !== (event.location ?? "")) event.component.removeAllProperties("x-apple-structured-location");
  setText(event, "location", location);
  setText(event, "description", notes);
}

function setTimes(event: ICAL.Event, start: ICAL.Time, end: ICAL.Time): void {
  event.startDate = start;
  event.endDate = end;
}

function touch({ component }: ICAL.Event): void {
  const sequence = Number(component.getFirstPropertyValue("sequence") ?? 0);
  component.updatePropertyWithValue("sequence", sequence + 1);
  component.updatePropertyWithValue("dtstamp", now());
  component.updatePropertyWithValue("last-modified", now());
}

function checkOrder({ start, end, isAllDay }: EventContent): void {
  const isWrong = isAllDay ? end <= start : new Date(end) < new Date(start);
  if (isWrong) throw new Error("The event ends before it starts.");
}

function setRepeat(master: ICAL.Event, repeat: Repeat | null): void {
  REPEATING.slice(0, 2).forEach((name) => master.component.removeAllProperties(name));
  if (!repeat) return;
  const days = daysUntilWeekday(master.startDate, repeat);
  if (days > 0) {
    const later = ICAL.Duration.fromSeconds(days * SECONDS_PER_DAY);
    setTimes(master, shift(master.startDate, later), shift(master.endDate, later));
  }
  master.component.addPropertyWithValue("rrule", writeRepeat(repeat, master.startDate));
}

export function createFile(content: EventContent, zone: ICAL.Timezone): { uid: string; data: string } {
  checkOrder(content);
  const uid = randomUUID().toUpperCase();
  const root = newFile();
  const component = new ICAL.Component("vevent");
  root.addSubcomponent(component);
  const event = eventOf(component);
  event.uid = uid;
  component.addPropertyWithValue("created", now());
  component.addPropertyWithValue("dtstamp", now());
  setTexts(event, content);
  setTimes(event, readTime(content.start, content.isAllDay, zone), readTime(content.end, content.isAllDay, zone));
  if (content.repeat && content.repeat !== "custom") setRepeat(event, content.repeat);
  return { uid, data: writeFile(root) };
}

const zoneFor = ({ startDate }: ICAL.Event, zone: ICAL.Timezone) =>
  startDate.isDate || startDate.zone === ICAL.Timezone.localTimezone || startDate.zone === ICAL.Timezone.utcTimezone
    ? zone
    : startDate.zone;

function changeOne(file: CalendarFile, key: string, content: EventContent, zone: ICAL.Timezone): void {
  const existing = file.overrides.find((each) => keyOf(each, file) === key);
  const base = existing ?? copyForOne(file, key, zone);
  const ownZone = zoneFor(file.master ?? base, zone);
  setTexts(base, content);
  setTimes(base, readTime(content.start, content.isAllDay, ownZone), readTime(content.end, content.isAllDay, ownZone));
  touch(base);
}

function copyForOne(file: CalendarFile, key: string, zone: ICAL.Timezone): ICAL.Event {
  const { place } = findOccurrence(file, key, zone);
  const component = new ICAL.Component(structuredClone(file.master!.component.toJSON()));
  file.root.addSubcomponent(component);
  REPEATING.forEach((name) => component.removeAllProperties(name));
  const copy = eventOf(component);
  copy.recurrenceId = place.start;
  return copy;
}

function mapDates({ component }: ICAL.Event, name: string, change: (time: ICAL.Time) => ICAL.Time | undefined): void {
  for (const property of component.getAllProperties(name)) {
    const times = property
      .getValues()
      .map((time) => change(time as ICAL.Time))
      .filter((time) => time !== undefined);
    component.removeProperty(property);
    for (const time of times) {
      const changed = new ICAL.Property(name);
      changed.setValue(time);
      if (!time.isDate && time.zone !== ICAL.Timezone.utcTimezone && time.zone !== ICAL.Timezone.localTimezone)
        changed.setParameter("tzid", time.zone.tzid);
      component.addProperty(changed);
    }
  }
}

function moveExceptions(file: CalendarFile, move: (time: ICAL.Time) => ICAL.Time): void {
  mapDates(file.master!, "exdate", move);
  for (const override of file.overrides) override.recurrenceId = move(override.recurrenceId);
}

function dropLostExceptions(file: CalendarFile): void {
  const master = file.master!;
  const exceptions = [
    ...file.overrides.map(({ recurrenceId }) => recurrenceId),
    ...master.component.getAllProperties("exdate").flatMap((property) => property.getValues() as ICAL.Time[]),
  ];
  const wanted = new Set(exceptions.map((time) => occurrenceKey(time, master)));
  const isSameKind = (time: ICAL.Time) => time.isDate === master.startDate.isDate;
  const withoutExceptions = eventOf(new ICAL.Component(structuredClone(master.component.toJSON()), file.root));
  withoutExceptions.component.removeAllProperties("exdate");
  const last = exceptions.reduce((latest, time) => (time.compare(latest) > 0 ? time : latest), master.startDate);
  const kept = new Set<string>();
  if (wanted.size > 0 && master.isRecurring()) {
    for (const date of datesOf(withoutExceptions)) {
      if (wanted.has(occurrenceKey(date, master))) kept.add(occurrenceKey(date, master));
      if (date.compare(last) > 0) break;
    }
  }
  const isKept = (time: ICAL.Time) => isSameKind(time) && kept.has(occurrenceKey(time, master));
  mapDates(master, "exdate", (time) => (isKept(time) ? time : undefined));
  for (const override of file.overrides)
    if (!isKept(override.recurrenceId)) file.root.removeSubcomponent(override.component);
}

function movedRepeat(repeat: EventContent["repeat"], days: number): Repeat | null {
  if (repeat === "custom")
    throw new Error(
      "This event repeats in a special way, so all of it cannot move to another day. Change only this event, or choose a new way to repeat.",
    );
  return repeat?.weekdays ? { ...repeat, weekdays: shiftWeekdays(repeat.weekdays, days) } : repeat;
}

function changeAll(file: CalendarFile, key: string | null, content: EventContent, zone: ICAL.Timezone): void {
  const master = file.master!;
  const { place, ...current } = findOccurrence(file, key, zone);
  const ownZone = zoneFor(master, zone);
  const [start, end] = [
    readTime(content.start, content.isAllDay, ownZone),
    readTime(content.end, content.isAllDay, ownZone),
  ];
  setTexts(master, content);
  touch(master);

  const isSameTime =
    content.start === current.start && content.end === current.end && content.isAllDay === current.isAllDay;
  const isSameRepeat = isDeepStrictEqual(content.repeat, current.repeat);
  if (isSameTime && isSameRepeat) return;
  if (content.isAllDay !== current.isAllDay) {
    const first = startOfDay(inZone(master.startDate, ownZone)).subtractDate(startOfDay(inZone(place.start, ownZone)));
    setTimes(master, shift(start, first), shift(end, first));
  } else if (!isSameTime) {
    const by = start.subtractDate(inZone(place.start, ownZone));
    const move = (time: ICAL.Time) => shift(inZone(time, ownZone), by);
    const first = move(master.startDate);
    moveExceptions(file, move);
    setTimes(master, first, shift(first, end.subtractDate(start)));
  }
  const days = daysBetween(start, inZone(place.start, ownZone));
  if (!isSameRepeat && content.repeat !== "custom") setRepeat(master, content.repeat);
  else if (days !== 0 && current.repeat) setRepeat(master, movedRepeat(current.repeat, days));
  if (master.component.hasProperty("rrule") || master.component.hasProperty("rdate")) dropLostExceptions(file);
  else removeExceptions(file);
}

function removeExceptions(file: CalendarFile): void {
  file.master!.component.removeAllProperties("exdate");
  file.overrides.forEach(({ component }) => file.root.removeSubcomponent(component));
}

export function changeFile(
  data: string,
  key: string | null,
  scope: Scope,
  content: EventContent,
  zone: ICAL.Timezone,
): string {
  checkOrder(content);
  const file = readFile(data);
  if (key !== null && (scope === "this" || !file.master)) changeOne(file, key, content, zone);
  else changeAll(file, key, content, zone);
  return writeFile(file.root);
}

export function removeOccurrence(data: string, key: string, zone: ICAL.Timezone): string | undefined {
  const file = readFile(data);
  const { master, overrides, root } = file;
  const override = overrides.find((each) => keyOf(each, file) === key);
  if (override) root.removeSubcomponent(override.component);
  if (!master) return overrides.length > 1 ? writeFile(root) : undefined;
  const time = override?.recurrenceId ?? findOccurrence(file, key, zone).place.start;
  const property = new ICAL.Property("exdate");
  const excluded = time.isDate ? time : inZone(time, master.startDate.zone);
  property.setValue(excluded);
  master.component.addProperty(property);
  mapDates(master, "exdate", (each) => each);
  touch(master);
  return datesOf(master).next().done ? undefined : writeFile(root);
}
