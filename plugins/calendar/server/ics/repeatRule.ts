import ICAL from "ical.js";
import { type Repeat, type Weekday, WEEKDAYS } from "../../shared/protocol.ts";
import { dateOf, inZone } from "./times.ts";

const FREQUENCIES = { DAILY: "day", WEEKLY: "week", MONTHLY: "month", YEARLY: "year" } as const;
const RULE_OF = { day: "DAILY", week: "WEEKLY", month: "MONTHLY", year: "YEARLY" } as const;

const isWeekday = (day: string): day is Weekday => (WEEKDAYS as readonly string[]).includes(day);
const onlyHas = (values: unknown[] | undefined, expected: number) =>
  values === undefined || (values.length === 1 && Number(values[0]) === expected);
export const weekdayOf = (time: ICAL.Time): Weekday => WEEKDAYS[(time.dayOfWeek(ICAL.Time.MONDAY) - 1) % 7]!;

function readWeekdays({ freq, parts }: ICAL.Recur, start: ICAL.Time): Weekday[] | undefined | "custom" {
  if (freq !== "WEEKLY") return parts.BYDAY ? "custom" : undefined;
  const days = parts.BYDAY ?? [weekdayOf(start)];
  return days.every(isWeekday) ? days : "custom";
}

export function readRepeat({ component, startDate }: ICAL.Event, zone: ICAL.Timezone): Repeat | "custom" | null {
  const rules = component.getAllProperties("rrule");
  const hasDates = component.hasProperty("rdate");
  if (rules.length === 0) return hasDates ? "custom" : null;
  const rule = rules[0]!.getFirstValue() as ICAL.Recur;
  const every = FREQUENCIES[rule.freq as keyof typeof FREQUENCIES];
  const { BYDAY: _, BYMONTHDAY, BYMONTH, ...others } = rule.parts;
  const weekdays = readWeekdays(rule, startDate);
  const isSimple =
    rules.length === 1 &&
    !hasDates &&
    every &&
    weekdays !== "custom" &&
    Object.keys(others).length === 0 &&
    onlyHas(BYMONTHDAY, startDate.day) &&
    onlyHas(BYMONTH, startDate.month) &&
    (every === "month" || every === "year" || (!BYMONTHDAY && !BYMONTH)) &&
    (every === "year" || !BYMONTH);
  if (!isSimple) return "custom";
  return {
    every,
    interval: rule.interval,
    ...(weekdays ? { weekdays } : {}),
    ...(rule.until ? { until: dateOf(inZone(rule.until, startDate.isDate ? zone : startZone(startDate, zone))) } : {}),
    ...(rule.count ? { count: rule.count } : {}),
  };
}

const startZone = (start: ICAL.Time, zone: ICAL.Timezone) =>
  start.zone === ICAL.Timezone.localTimezone ? zone : start.zone;

function endOfDay(date: string, start: ICAL.Time): ICAL.Time {
  const day = ICAL.Time.fromDateString(date);
  if (start.isDate) return day;
  return new ICAL.Time(
    { year: day.year, month: day.month, day: day.day, hour: 23, minute: 59, second: 59, isDate: false },
    start.zone,
  ).convertToZone(ICAL.Timezone.utcTimezone);
}

export function writeRepeat({ every, interval, weekdays, until, count }: Repeat, start: ICAL.Time): ICAL.Recur {
  return new ICAL.Recur({
    freq: RULE_OF[every],
    interval,
    ...(every === "week" && weekdays?.length ? { byday: weekdays } : {}),
    ...(until ? { until: endOfDay(until, start) } : count ? { count } : {}),
  });
}

export function shiftWeekdays(weekdays: Weekday[], days: number): Weekday[] {
  return weekdays.map((day) => WEEKDAYS[(((WEEKDAYS.indexOf(day) + days) % 7) + 7) % 7]!);
}

export function daysUntilWeekday(start: ICAL.Time, { every, weekdays }: Repeat): number {
  if (every !== "week" || !weekdays?.length) return 0;
  const today = WEEKDAYS.indexOf(weekdayOf(start));
  return Math.min(...weekdays.map((day) => (WEEKDAYS.indexOf(day) - today + 7) % 7));
}
