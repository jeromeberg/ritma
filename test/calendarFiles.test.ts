import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "../plugins/calendar/server/ics/calendarFile.ts";
import { changeFile, createFile, removeOccurrence } from "../plugins/calendar/server/ics/changeEvent.ts";
import { type Occurrence, occurrencesIn } from "../plugins/calendar/server/ics/occurrences.ts";
import { zoneOf } from "../plugins/calendar/server/ics/zones.ts";
import type { EventContent, Repeat } from "../plugins/calendar/shared/protocol.ts";

const berlin = zoneOf("Europe/Berlin");
const MEETING: EventContent = {
  title: "Meeting",
  start: "2026-03-16T08:00:00.000Z",
  end: "2026-03-16T09:00:00.000Z",
  isAllDay: false,
  location: "",
  notes: "",
  repeat: null,
};
const weekly = (more: Partial<Repeat> = {}): Repeat => ({ every: "week", interval: 1, weekdays: ["MO"], ...more });

const list = (data: string, from = "2026-03-01", to = "2026-04-20"): Occurrence[] =>
  occurrencesIn(readFile(data), { from, to }, berlin).sort((one, other) => one.start.localeCompare(other.start));
const starts = (data: string, from?: string, to?: string) =>
  list(data, from, to).map(({ start }) => start.slice(5, 16));
const create = (more: Partial<EventContent> = {}) => createFile({ ...MEETING, ...more }, berlin).data;
const contentOf = ({ key: _, guests: __, ...content }: Occurrence): EventContent => content;
const ics = (...lines: string[]) =>
  ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Test//EN", ...lines, "END:VCALENDAR", ""].join("\r\n");

test("a weekly event keeps its local time when the clocks change", () => {
  const data = create({ repeat: weekly({ until: "2026-04-06" }) });
  assert.deepEqual(starts(data), ["03-16T08:00", "03-23T08:00", "03-30T07:00", "04-06T07:00"]);
  assert.match(data, /BEGIN:VTIMEZONE\r\nTZID:Europe\/Berlin/);
  assert.match(data, /DTSTART;TZID=Europe\/Berlin:20260316T090000/);
  assert.deepEqual(list(data)[0]!.repeat, weekly({ until: "2026-04-06" }));
});

test("a series begins on the first of its weekdays", () => {
  const data = create({ repeat: weekly({ weekdays: ["WE", "FR"], count: 3 }) });
  assert.deepEqual(starts(data), ["03-18T08:00", "03-20T08:00", "03-25T08:00"]);
});

test("one date of a series changes, moves and disappears without touching the others", () => {
  const data = create({ repeat: weekly({ count: 4 }) });
  const second = list(data)[1]!;
  const moved = changeFile(
    data,
    second.key,
    "this",
    { ...contentOf(second), title: "Late meeting", start: "2026-03-24T15:00:00.000Z", end: "2026-03-24T16:00:00.000Z" },
    berlin,
  );
  assert.deepEqual(
    list(moved).map(({ title, start }) => [title, start.slice(5, 16)]),
    [
      ["Meeting", "03-16T08:00"],
      ["Late meeting", "03-24T15:00"],
      ["Meeting", "03-30T07:00"],
      ["Meeting", "04-06T07:00"],
    ],
  );
  assert.deepEqual(starts(moved, "2026-03-24", "2026-03-25"), ["03-24T15:00"]);
  assert.deepEqual(starts(moved, "2026-03-23", "2026-03-24"), []);

  const again = changeFile(
    moved,
    second.key,
    "this",
    { ...contentOf(list(moved)[1]!), title: "Later meeting" },
    berlin,
  );
  assert.equal(list(again)[1]!.title, "Later meeting");
  const without = removeOccurrence(again, second.key!, berlin)!;
  assert.deepEqual(starts(without), ["03-16T08:00", "03-30T07:00", "04-06T07:00"]);
  const rest = list(without).reduce<string | undefined>(
    (left, { key }) => removeOccurrence(left!, key!, berlin),
    without,
  );
  assert.equal(rest, undefined);
});

test("moving a whole series moves its weekdays and keeps its exceptions", () => {
  const data = create({ repeat: weekly({ weekdays: ["MO", "WE"], count: 6 }) });
  const [, second, third, fourth] = list(data);
  const withChange = changeFile(data, second!.key, "this", { ...contentOf(second!), title: "Special" }, berlin);
  const withGap = removeOccurrence(withChange, third!.key!, berlin)!;
  const moved = changeFile(
    withGap,
    fourth!.key,
    "all",
    { ...contentOf(fourth!), start: "2026-03-26T10:30:00.000Z", end: "2026-03-26T12:00:00.000Z" },
    berlin,
  );
  assert.deepEqual(
    list(moved).map(({ title, start }) => [title, start.slice(5, 16)]),
    [
      ["Meeting", "03-17T10:30"],
      ["Special", "03-18T08:00"],
      ["Meeting", "03-26T10:30"],
      ["Meeting", "03-31T09:30"],
      ["Meeting", "04-02T09:30"],
    ],
  );
  assert.deepEqual((list(moved)[0]!.repeat as Repeat).weekdays, ["TU", "TH"]);
  assert.equal(list(moved)[0]!.end, "2026-03-17T12:00:00.000Z");
});

test("a new way to repeat drops exceptions that no longer fit, and none drops them all", () => {
  const data = create({ repeat: weekly({ count: 4 }) });
  const [first, second, third] = list(data);
  const changed = changeFile(
    removeOccurrence(data, third!.key!, berlin)!,
    second!.key,
    "this",
    { ...contentOf(second!), title: "Special" },
    berlin,
  );
  const everyOther = changeFile(
    changed,
    first!.key,
    "all",
    { ...contentOf(first!), repeat: weekly({ interval: 2, count: 3 }) },
    berlin,
  );
  assert.deepEqual(
    list(everyOther).map(({ title, start }) => [title, start.slice(5, 10)]),
    [
      ["Meeting", "03-16"],
      ["Meeting", "04-13"],
    ],
  );
  const once = changeFile(changed, first!.key, "all", { ...contentOf(first!), repeat: null }, berlin);
  assert.deepEqual(starts(once), ["03-16T08:00"]);
  assert.doesNotMatch(once, /EXDATE|RECURRENCE-ID|FREQ=WEEKLY/);
});

test("whole days have no time zone, and an event can become one", () => {
  const holiday = create({ title: "Holiday", start: "2026-03-28", end: "2026-03-31", isAllDay: true });
  assert.match(holiday, /DTSTART;VALUE=DATE:20260328\r\nDTEND;VALUE=DATE:20260331/);
  assert.equal(list(holiday, "2026-03-30", "2026-03-31").length, 1);
  assert.equal(list(holiday, "2026-03-31", "2026-04-01").length, 0);
  const series = create({ repeat: weekly({ count: 3 }) });
  const second = list(series)[1]!;
  const allDay = changeFile(
    series,
    second.key,
    "all",
    { ...contentOf(second), isAllDay: true, start: "2026-03-23", end: "2026-03-24" },
    berlin,
  );
  assert.deepEqual(
    list(allDay).map(({ start, end }) => [start, end]),
    [
      ["2026-03-16", "2026-03-17"],
      ["2026-03-23", "2026-03-24"],
      ["2026-03-30", "2026-03-31"],
    ],
  );
});

test("events of other programs keep what this plugin does not know", () => {
  const data = ics(
    "BEGIN:VEVENT",
    "UID:x",
    "DTSTART;TZID=America/New_York:20260302T090000",
    "DTEND;TZID=America/New_York:20260302T100000",
    "RRULE:FREQ=MONTHLY;BYDAY=1MO",
    "SUMMARY:Review",
    "X-CUSTOM:keep",
    "SEQUENCE:4",
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "TRIGGER:-PT15M",
    "END:VALARM",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:x",
    "RECURRENCE-ID:20260406T130000Z",
    "DTSTART;TZID=America/New_York:20260320T090000",
    "DTEND;TZID=America/New_York:20260320T100000",
    "SUMMARY:Early review",
    "END:VEVENT",
  );
  assert.deepEqual(
    list(data).map(({ title, start, repeat }) => [title, start.slice(5, 16), repeat]),
    [
      ["Review", "03-02T14:00", "custom"],
      ["Early review", "03-20T13:00", "custom"],
    ],
  );
  const [first] = list(data);
  const later = changeFile(
    data,
    first!.key,
    "all",
    { ...contentOf(first!), start: "2026-03-02T15:00:00.000Z", end: "2026-03-02T16:00:00.000Z" },
    berlin,
  );
  assert.deepEqual(starts(later, "2026-03-01", "2026-05-10"), ["03-02T15:00", "03-20T13:00", "05-04T14:00"]);
  assert.match(later, /X-CUSTOM:keep/);
  assert.match(later, /TRIGGER:-PT15M/);
  assert.match(later, /SEQUENCE:5/);
  assert.match(later, /RRULE:FREQ=MONTHLY;BYDAY=1MO/);
  assert.throws(
    () =>
      changeFile(
        data,
        first!.key,
        "all",
        { ...contentOf(first!), start: "2026-03-03T14:00:00.000Z", end: "2026-03-03T15:00:00.000Z" },
        berlin,
      ),
    /repeats in a special way/,
  );
});

test("times without a zone are in the time zone of the user, and simple rules are recognised", () => {
  const data = ics(
    "BEGIN:VEVENT",
    "UID:y",
    "DTSTART:20260310T080000",
    "DURATION:PT30M",
    "SUMMARY:Pills",
    "RRULE:FREQ=YEARLY;BYMONTH=3;BYMONTHDAY=10",
    "END:VEVENT",
  );
  assert.deepEqual(
    list(data).map(({ start, end, repeat }) => [start, end, repeat]),
    [["2026-03-10T07:00:00.000Z", "2026-03-10T07:30:00.000Z", { every: "year", interval: 1 }]],
  );
  assert.throws(() => create({ end: "2026-03-16T07:00:00.000Z" }), /ends before it starts/);
});
