export const WEEKDAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"] as const;
export type Weekday = (typeof WEEKDAYS)[number];
export type Repeat = {
  every: "day" | "week" | "month" | "year";
  interval: number;
  weekdays?: Weekday[];
  until?: string;
  count?: number;
};
export type EventContent = {
  title: string;
  start: string;
  end: string;
  isAllDay: boolean;
  location: string;
  notes: string;
  repeat: Repeat | "custom" | null;
};
export type EventEntry = EventContent & { id: string; calendar: string; guests: number };
export type Scope = "this" | "all";

export type Access = "view" | "edit";
export type AccountKind = "icloud" | "caldav";
export type AccountEntry = { id: string; kind: AccountKind; user: string; server: string; problem: string | null };
export type CalendarEntry = {
  id: string;
  account: string | null;
  name: string;
  color: string;
  isHidden: boolean;
  access: Record<string, Access>;
};
export type CalendarSettings = Pick<CalendarEntry, "name" | "color" | "access"> & { id?: string };
export type Overview = { calendars: CalendarEntry[]; accounts: AccountEntry[] };
export type EventList = { events: EventEntry[]; problems: string[] };
