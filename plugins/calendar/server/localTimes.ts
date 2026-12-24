import ICAL from "ical.js";
import type { EventContent } from "../shared/protocol.ts";
import { zoneOf } from "./ics/zones.ts";

type Times = Pick<EventContent, "start" | "end" | "isAllDay">;

const DATE = /^\d{4}-\d\d-\d\d$/;
const LOCAL_TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d$/;
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

export const addDays = (date: string, days: number) =>
  new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);

export function toLocalTime(instant: string, timeZone: string): string {
  return ICAL.Time.fromJSDate(new Date(instant), true).convertToZone(zoneOf(timeZone)).toString().slice(0, 16);
}

function toInstant(local: string, timeZone: string): string {
  if (!LOCAL_TIME.test(local)) throw new Error(`Write the time ${local} like 2026-01-31T14:30.`);
  const [year, month, day, hour, minute] = local.split(/[-T:]/).map(Number);
  return new Date(
    new ICAL.Time({ year, month, day, hour, minute, second: 0, isDate: false }, zoneOf(timeZone)).toUnixTime() * 1000,
  ).toISOString();
}

export function readTimes(start: string, end: string | undefined, timeZone: string): Times {
  if (DATE.test(start)) {
    if (end !== undefined && !DATE.test(end)) throw new Error("Give both as a date, or both with a time.");
    return { isAllDay: true, start, end: addDays(end ?? start, 1) };
  }
  const from = toInstant(start, timeZone);
  return {
    isAllDay: false,
    start: from,
    end: end === undefined ? new Date(Date.parse(from) + HOUR_MS).toISOString() : toInstant(end, timeZone),
  };
}

export function moveTimes(
  { start, end, isAllDay }: Times,
  wantedStart: string | undefined,
  wantedEnd: string | undefined,
  timeZone: string,
): Partial<Times> {
  if (wantedStart === undefined && wantedEnd === undefined) return {};
  const from = wantedStart ?? (isAllDay ? start : toLocalTime(start, timeZone));
  if (wantedEnd !== undefined || DATE.test(from) !== isAllDay) return readTimes(from, wantedEnd, timeZone);
  const moved = readTimes(from, undefined, timeZone);
  const length = Date.parse(end) - Date.parse(start);
  return isAllDay
    ? { ...moved, end: new Date(Date.parse(moved.start) + length).toISOString().slice(0, 10) }
    : { ...moved, end: new Date(Date.parse(moved.start) + length).toISOString() };
}
