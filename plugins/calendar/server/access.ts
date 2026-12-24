import type { Access } from "../shared/protocol.ts";
import { parseEventId } from "./eventId.ts";
import type { Planner } from "./planner.ts";
import type { Calendar } from "./registry.ts";

const NONE =
  "You cannot use any calendar yet. The user chooses this on the Calendar page, in the settings of a calendar.";

export const calendarsFor = ({ registry }: Planner, agent: string): Calendar[] =>
  registry.calendars().filter(({ access }) => access[agent]);

export function namedCalendars(planner: Planner, agent: string, name: string | undefined): Calendar[] {
  const allowed = calendarsFor(planner, agent);
  if (allowed.length === 0) throw new Error(NONE);
  if (name === undefined) return allowed;
  const found = allowed.filter((each) => each.id === name || each.name.toLowerCase() === name.trim().toLowerCase());
  if (found.length === 0)
    throw new Error(`You cannot use the calendar ${name}. You can use: ${allowed.map((each) => each.name).join(", ")}`);
  return found;
}

export function calendarToEdit(planner: Planner, agent: string, name: string): Calendar {
  const [calendar, another] = namedCalendars(planner, agent, name).filter(({ access }) => access[agent] === "edit");
  if (!calendar) throw new Error("You can only view this calendar. The user can change that on the Calendar page.");
  if (another) throw new Error("More than one calendar has this name. Give the id instead.");
  return calendar;
}

export function checkEvent({ registry }: Planner, agent: string, id: string, wanted: Access): void {
  const { calendar } = parseEventId(id);
  const access = registry.calendars().find((each) => each.id === calendar)?.access[agent];
  if (!access) throw new Error("You cannot use the calendar of this event.");
  if (wanted === "edit" && access !== "edit")
    throw new Error("You can only view this calendar. The user can change that on the Calendar page.");
}
