import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { callerOf } from "../../common/server/caller.ts";
import { ONLY_FOR_AGENTS, say } from "../../common/server/results.ts";
import { type EventEntry, WEEKDAYS } from "../shared/protocol.ts";
import { calendarsFor, calendarToEdit, checkEvent, namedCalendars } from "./access.ts";
import { describeCalendar, describeEvent } from "./describeEvents.ts";
import { addDays, moveTimes, readTimes, toLocalTime } from "./localTimes.ts";
import type { Planner } from "./planner.ts";

const MAX_EVENTS = 200;
const MAX_DAYS = 400;
const DAYS_BY_DEFAULT = 7;

const time = z
  .string()
  .describe("Local time like 2026-01-31T14:30, or a date like 2026-01-31 for an event that takes the whole day");
const event = z.string().describe("Id of the event, from list_events");
const applyTo = z.enum(["this", "all"]);
const text = { title: z.string().min(1).max(500), location: z.string().max(1_000), notes: z.string().max(20_000) };
const repeat = z.object({
  every: z.enum(["day", "week", "month", "year"]),
  interval: z.number().int().min(1).max(999).default(1).describe("2 with week means every other week"),
  weekdays: z.array(z.enum(WEEKDAYS)).min(1).optional().describe("Only with week"),
  until: z.iso.date().optional().describe("Last day"),
  count: z.number().int().min(1).max(999).optional().describe("Number of times, instead of until"),
});

export function registerAgentTools(server: McpServer, planner: Planner): void {
  const { registry } = planner;
  const describe = (entry: EventEntry) =>
    describeEvent(entry, registry.calendar(entry.calendar).name, registry.timeZone());

  server.registerTool(
    "list_calendars",
    {
      title: "List calendars",
      description: "Lists the calendars you can use, the time zone and the current time.",
      annotations: { readOnlyHint: true },
      _meta: ONLY_FOR_AGENTS,
    },
    (extra) => {
      const caller = callerOf(extra);
      const calendars = calendarsFor(planner, caller);
      if (calendars.length === 0)
        return say(
          "You cannot use any calendar yet. The user chooses this on the Calendar page, in the settings of a calendar.",
        );
      return say(
        [
          `It is ${toLocalTime(new Date().toISOString(), registry.timeZone())} in ${registry.timeZone()}. All times are in this time zone.`,
          ...calendars.map((calendar) => describeCalendar(calendar, caller)),
        ].join("\n"),
      );
    },
  );

  server.registerTool(
    "list_events",
    {
      title: "List events",
      description: `Lists events in order of time, from the calendars you can use. Without dates: the next ${DAYS_BY_DEFAULT} days.`,
      inputSchema: {
        from: z.iso.date().optional().describe("First day, for example 2026-01-31. Default: today"),
        to: z.iso.date().optional().describe(`Last day. Default: ${DAYS_BY_DEFAULT} days from the first day`),
        calendar: z.string().optional().describe("Name or id of one calendar"),
        search: z.string().optional().describe("Only events with this text in the title, place or notes"),
      },
      annotations: { readOnlyHint: true },
      _meta: ONLY_FOR_AGENTS,
    },
    async ({ from, to, calendar, search }, extra) => {
      const calendars = namedCalendars(planner, callerOf(extra), calendar);
      const first = from ?? toLocalTime(new Date().toISOString(), registry.timeZone()).slice(0, 10);
      const last = to ?? addDays(first, DAYS_BY_DEFAULT);
      if (last < first) throw new Error("The last day is before the first day.");
      if (last > addDays(first, MAX_DAYS)) throw new Error(`Ask for at most ${MAX_DAYS} days at once.`);
      const { events, problems } = await planner.list(calendars, { from: first, to: addDays(last, 1) });
      const wanted = search?.toLowerCase();
      const found = wanted
        ? events.filter(({ title, location, notes }) =>
            [title, location, notes].some((text) => text.toLowerCase().includes(wanted)),
          )
        : events;
      const more = found.length - MAX_EVENTS;
      return say(
        [
          found.length === 0
            ? `No events from ${first} to ${last}.`
            : `Events from ${first} to ${last}, in ${registry.timeZone()}:`,
          ...found.slice(0, MAX_EVENTS).map(describe),
          ...(more > 0 ? [`${more} more. Ask for fewer days.`] : []),
          ...problems.map((problem) => `Not complete. ${problem}`),
        ].join("\n"),
      );
    },
  );

  server.registerTool(
    "create_event",
    {
      title: "Create an event",
      description: "Adds an event to a calendar that you can change.",
      inputSchema: {
        calendar: z.string().describe("Name or id of the calendar"),
        title: text.title,
        start: time,
        end: time
          .optional()
          .describe("End, in the same form as start. For whole days: the last day. Default: one hour, or one day"),
        location: text.location.default(""),
        notes: text.notes.default(""),
        repeat: repeat.optional(),
      },
      annotations: { destructiveHint: false },
      _meta: ONLY_FOR_AGENTS,
    },
    async ({ calendar, start, end, repeat, ...texts }, extra) => {
      const { id } = calendarToEdit(planner, callerOf(extra), calendar);
      const created = await planner.create(id, {
        ...texts,
        ...readTimes(start, end, registry.timeZone()),
        repeat: repeat ?? null,
      });
      return say(`Created:\n${describe(created)}`);
    },
  );

  server.registerTool(
    "change_event",
    {
      title: "Change an event",
      description:
        "Changes an event. Give only what should change. A new start keeps the length, unless you give an end too.",
      inputSchema: {
        event,
        apply_to: applyTo.default("this").describe("For an event that repeats: only this date, or all dates"),
        title: text.title.optional(),
        start: time.optional(),
        end: time.optional().describe("For whole days: the last day"),
        location: text.location.optional(),
        notes: text.notes.optional(),
        repeat: repeat
          .nullable()
          .optional()
          .describe("New way to repeat, or null to stop repeating. Only with apply_to all"),
      },
      annotations: { destructiveHint: true },
      _meta: ONLY_FOR_AGENTS,
    },
    async ({ event, apply_to, start, end, ...change }, extra) => {
      checkEvent(planner, callerOf(extra), event, "edit");
      const current = await planner.event(event);
      if (change.repeat !== undefined && apply_to === "this" && current.repeat)
        throw new Error("Only all dates together can repeat in a new way. Use apply_to all.");
      const given = Object.fromEntries(Object.entries(change).filter(([, value]) => value !== undefined));
      await planner.change(event, apply_to, { ...given, ...moveTimes(current, start, end, registry.timeZone()) });
      return say("Changed.");
    },
  );

  server.registerTool(
    "delete_event",
    {
      title: "Delete an event",
      description: "Deletes an event. This cannot be undone.",
      inputSchema: {
        event,
        apply_to: applyTo.default("this").describe("For an event that repeats: only this date, or all dates"),
      },
      annotations: { destructiveHint: true },
      _meta: ONLY_FOR_AGENTS,
    },
    async ({ event, apply_to }, extra) => {
      checkEvent(planner, callerOf(extra), event, "edit");
      await planner.remove(event, apply_to);
      return say("Deleted.");
    },
  );
}
