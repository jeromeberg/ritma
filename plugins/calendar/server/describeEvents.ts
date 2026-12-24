import type { EventEntry, Repeat } from "../shared/protocol.ts";
import { addDays, toLocalTime } from "./localTimes.ts";
import type { Calendar } from "./registry.ts";

const MAX_NOTES = 500;
const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();
const shorten = (text: string) => (text.length > MAX_NOTES ? `${text.slice(0, MAX_NOTES)}...` : text);

function describeRepeat({ every, interval, weekdays, until, count }: Repeat): string {
  const days = weekdays ? ` on ${weekdays.join(", ")}` : "";
  const end = until ? ` until ${until}` : count ? `, ${count} times` : "";
  return `every ${interval === 1 ? every : `${interval} ${every}s`}${days}${end}`;
}

function describeTime({ start, end, isAllDay }: EventEntry, timeZone: string): string {
  if (isAllDay) {
    const last = addDays(end, -1);
    return last > start ? `${start} to ${last}, all day` : `${start}, all day`;
  }
  const [from, to] = [toLocalTime(start, timeZone), toLocalTime(end, timeZone)];
  return `${from} to ${from.slice(0, 10) === to.slice(0, 10) ? to.slice(11) : to}`;
}

export function describeEvent(event: EventEntry, calendar: string, timeZone: string): string {
  const { id, title, location, notes, repeat, guests } = event;
  return [
    `- ${describeTime(event, timeZone)}: ${oneLine(title) || "(no title)"}`,
    `  calendar: ${calendar}`,
    ...(location ? [`  place: ${oneLine(location)}`] : []),
    ...(repeat ? [`  repeats ${repeat === "custom" ? "in a special way" : describeRepeat(repeat)}`] : []),
    ...(guests > 0 ? ["  has guests, so you cannot change it"] : []),
    ...(notes ? [`  notes: ${oneLine(shorten(notes))}`] : []),
    `  id: ${id}`,
  ].join("\n");
}

export const describeCalendar = ({ id, name, access }: Calendar, agent: string) =>
  `- ${oneLine(name)}: you can ${access[agent] === "edit" ? "view and change it" : "only view it"}, id ${id}`;
