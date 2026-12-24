import ICAL from "ical.js";

const isZoned = ({ zone }: ICAL.Time) => zone !== ICAL.Timezone.localTimezone;

export function inZone(time: ICAL.Time, zone: ICAL.Timezone): ICAL.Time {
  if (time.isDate) return time.clone();
  if (isZoned(time)) return time.convertToZone(zone);
  const fixed = time.clone();
  fixed.zone = zone;
  return fixed;
}

export const toInstant = (time: ICAL.Time, zone: ICAL.Timezone): number => inZone(time, zone).toUnixTime() * 1000;
export const dateOf = (time: ICAL.Time): string => time.toString().slice(0, 10);

export function writeTime(time: ICAL.Time, zone: ICAL.Timezone): string {
  return time.isDate ? dateOf(time) : new Date(toInstant(time, zone)).toISOString();
}

export function readTime(text: string, isAllDay: boolean, zone: ICAL.Timezone): ICAL.Time {
  if (isAllDay) return ICAL.Time.fromDateString(text.slice(0, 10));
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) throw new Error(`${text} is not a time.`);
  return ICAL.Time.fromJSDate(date, true).convertToZone(zone);
}

export function shift(time: ICAL.Time, by: ICAL.Duration): ICAL.Time {
  const shifted = time.clone();
  shifted.addDuration(by);
  return shifted;
}
