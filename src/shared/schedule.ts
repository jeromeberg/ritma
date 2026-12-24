export type Schedule = { days: number[]; time: string };

export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DAY_PATTERN = "(?:[0-7]|sun|mon|tue|wed|thu|fri|sat)";
const DAY_PART = new RegExp(`^(${DAY_PATTERN})(?:-(${DAY_PATTERN}))?$`);

const inOrder = (days: number[]): number[] => [...new Set(days)].sort((a, b) => a - b);

function dayNumber(text: string): number {
  const named = DAYS.findIndex((day) => day.toLowerCase().startsWith(text));
  return named === -1 ? Number(text) : named;
}

function expandPart(part: string): number[] | null {
  const match = DAY_PART.exec(part);
  if (!match?.[1]) return null;
  const first = dayNumber(match[1]);
  const last = match[2] === undefined ? first : dayNumber(match[2]);
  const end = last === 0 && first > 0 ? 7 : last;
  if (first > end) return null;
  return Array.from({ length: end - first + 1 }, (_, index) => (first + index) % 7);
}

function parseDays(field: string): number[] | null {
  if (field === "*") return [0, 1, 2, 3, 4, 5, 6];
  const parts = field.toLowerCase().split(",").map(expandPart);
  return parts.includes(null) ? null : inOrder(parts.flatMap((part) => part ?? []));
}

function parseTime(minute: string, hour: string): string | null {
  if (!/^\d{1,2}$/.test(minute) || !/^\d{1,2}$/.test(hour) || Number(minute) > 59 || Number(hour) > 23) return null;
  return `${hour.padStart(2, "0")}:${minute.padStart(2, "0")}`;
}

export function parseSchedule(cron: string): Schedule | null {
  const [minute = "", hour = "", date, month, weekday = "", ...rest] = cron.trim().split(/\s+/);
  if (date !== "*" || month !== "*" || rest.length > 0) return null;
  const time = parseTime(minute, hour);
  const days = parseDays(weekday);
  return time && days ? { days, time } : null;
}

function toRanges(days: number[]): string {
  const ranges: [number, number][] = [];
  for (const day of days) {
    const last = ranges.at(-1);
    if (last && last[1] === day - 1) last[1] = day;
    else ranges.push([day, day]);
  }
  return ranges
    .map(([first, last]) =>
      first === last ? `${first}` : last === first + 1 ? `${first},${last}` : `${first}-${last}`,
    )
    .join(",");
}

export function toCron({ days, time }: Schedule): string {
  const [hour, minute] = time.split(":").map(Number);
  const sorted = inOrder(days);
  return `${minute} ${hour} * * ${sorted.length === 7 ? "*" : toRanges(sorted)}`;
}

function describeDays(days: number[]): string {
  const known: Record<string, string> = { "0,1,2,3,4,5,6": "Every day", "1,2,3,4,5": "Weekdays", "0,6": "Weekends" };
  const group = known[days.join(",")];
  if (group) return group;
  const names = days.toSorted((a, b) => (a || 7) - (b || 7)).map((day) => DAYS[day]);
  return names.length === 1 ? `Every ${names[0]}` : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

export function describeSchedule(cron: string): string {
  const schedule = parseSchedule(cron);
  return schedule ? `${describeDays(schedule.days)} at ${schedule.time}` : cron;
}
