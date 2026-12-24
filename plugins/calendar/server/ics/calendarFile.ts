import ICAL from "ical.js";
import { addMissingZones } from "./zones.ts";
import { inZone } from "./times.ts";

export type CalendarFile = { root: ICAL.Component; master?: ICAL.Event; overrides: ICAL.Event[] };

export const eventOf = (component: ICAL.Component) =>
  new ICAL.Event(component, { exceptions: [], strictExceptions: true });

export function readFile(data: string): CalendarFile {
  const root = new ICAL.Component(ICAL.parse(data));
  addMissingZones(root);
  const events = root.getAllSubcomponents("vevent").map(eventOf);
  return {
    root,
    master: events.find((event) => !event.isRecurrenceException()),
    overrides: events.filter((event) => event.isRecurrenceException()),
  };
}

export function newFile(): ICAL.Component {
  const root = new ICAL.Component("vcalendar");
  root.addPropertyWithValue("version", "2.0");
  root.addPropertyWithValue("prodid", "-//ritma//calendar//EN");
  return root;
}

export function writeFile(root: ICAL.Component): string {
  addMissingZones(root);
  return root.toString();
}

export function occurrenceKey(time: ICAL.Time, { startDate }: ICAL.Event): string {
  return (
    time.isDate || startDate.isDate || startDate.zone === ICAL.Timezone.localTimezone
      ? time
      : inZone(time, startDate.zone)
  ).toICALString();
}
