import { Cron } from "croner";
import type { Thread, When } from "../../shared/types.ts";
import type { App } from "../app.ts";
import { UserError } from "../errors.ts";

function clockTime(app: App): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: app.config.global.timezone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(app.now());
}

export function isNight(app: App): boolean {
  const { start, end } = app.config.global.night_window;
  const time = clockTime(app);
  return start < end ? time >= start && time < end : time >= start || time < end;
}

export function nextRunAfter(schedule: string, timezone: string, after: number): number | null {
  return new Cron(schedule, { timezone, mode: "5-part" }).nextRun(new Date(after))?.getTime() ?? null;
}

function nextNight(app: App): number {
  if (isNight(app)) return app.now();
  const [hour, minute] = app.config.global.night_window.start.split(":").map(Number);
  return nextRunAfter(`${minute} ${hour} * * *`, app.config.global.timezone, app.now()) ?? app.now();
}

export function parseWhen(app: App, text: string): When {
  if (text === "now" || text === "tonight") return { kind: text };
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(text))
    throw new UserError('Write the time as "now", "tonight" or like 2026-01-31T09:00');
  const time = new Cron(`${text}:00`, { timezone: app.config.global.timezone }).nextRun(new Date(app.now()));
  if (!time) throw new UserError("Choose a time in the future");
  return { kind: "at", time: time.getTime() };
}

export type Timing = Pick<Thread, "notBefore" | "night" | "parked">;

export function timingOf(app: App, when: When): Timing {
  if (when.kind === "now") return { notBefore: null, night: false, parked: false };
  if (when.kind === "unscheduled") return { notBefore: null, night: false, parked: true };
  if (when.kind === "tonight") return { notBefore: nextNight(app), night: true, parked: false };
  if (when.time <= app.now()) throw new UserError("Choose a time in the future");
  return { notBefore: when.time, night: false, parked: false };
}
