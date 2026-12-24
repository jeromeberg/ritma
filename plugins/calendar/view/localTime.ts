import type { EventContent } from "../shared/protocol.ts";

type Times = Pick<EventContent, "start" | "end" | "isAllDay">;
export type LocalTimes = Times;

const HOUR_MS = 3_600_000;
const pad = (value: number) => String(value).padStart(2, "0");

export const localDate = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const localTime = (date: Date) => `${localDate(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;

export function addDays(date: string, days: number): string {
  const moved = new Date(`${date.slice(0, 10)}T12:00`);
  moved.setDate(moved.getDate() + days);
  return localDate(moved);
}

export function toLocal({ start, end, isAllDay }: Times): LocalTimes {
  return isAllDay
    ? { isAllDay, start: `${start}T09:00`, end: `${addDays(end, -1)}T10:00` }
    : { isAllDay, start: localTime(new Date(start)), end: localTime(new Date(end)) };
}

export function fromLocal({ start, end, isAllDay }: LocalTimes): Times {
  if (!start || !end) throw new Error("Enter the start and the end.");
  return isAllDay
    ? { isAllDay, start: start.slice(0, 10), end: addDays(end, 1) }
    : { isAllDay, start: new Date(start).toISOString(), end: new Date(end).toISOString() };
}

export function moveStart({ start, end, isAllDay }: LocalTimes, newStart: string): LocalTimes {
  const length = new Date(end).getTime() - new Date(start).getTime();
  const isUsable = newStart !== "" && !Number.isNaN(length);
  return {
    isAllDay,
    start: newStart,
    end: isUsable ? localTime(new Date(new Date(newStart).getTime() + length)) : end,
  };
}

export function nextHour(day = new Date()): Times {
  const start = new Date(day);
  start.setHours(new Date().getHours() + 1, 0, 0, 0);
  return { isAllDay: false, start: start.toISOString(), end: new Date(start.getTime() + HOUR_MS).toISOString() };
}

type Moved = { start: Date | null; end: Date | null; startStr: string; endStr: string; allDay: boolean };

export function movedTimes({ start, end, startStr, endStr, allDay }: Moved): Times {
  if (allDay) return { isAllDay: true, start: startStr, end: endStr || addDays(startStr, 1) };
  return {
    isAllDay: false,
    start: start!.toISOString(),
    end: (end ?? new Date(start!.getTime() + HOUR_MS)).toISOString(),
  };
}
