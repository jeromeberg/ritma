import {
  createCalendarObject,
  type DAVCalendarObject,
  deleteCalendarObject,
  fetchCalendarObjects,
  updateCalendarObject,
} from "tsdav";
import type { Connection } from "./caldavAccount.ts";
import { GONE, type Store, type StoredFile } from "./store.ts";

const DAY_MS = 86_400_000;
const PROBLEMS: Record<number, string> = {
  403: "This calendar can only be read.",
  404: GONE,
  412: "This event was changed somewhere else in the meantime. Look at it again, then repeat your change.",
};

function check({ ok, status }: Response): void {
  if (!ok) throw new Error(PROBLEMS[status] ?? `The calendar server refused this (${status}).`);
}

const widen = (date: string, days: number) => new Date(Date.parse(date) + days * DAY_MS).toISOString();
const nameOf = (url: string) => decodeURIComponent(new URL(url).pathname.split("/").at(-1) ?? "");
const toFile = ({ url, data, etag }: DAVCalendarObject): StoredFile => ({
  name: nameOf(url),
  data: String(data ?? ""),
  ...(etag ? { version: etag } : {}),
});

export function openCaldavStore({ options }: Connection, url: string): Store {
  const calendar = { url };
  const urlOf = (name: string) => new URL(encodeURIComponent(name), url).href;
  const toObject = ({ name, version }: StoredFile, data?: string): DAVCalendarObject => ({
    url: urlOf(name),
    ...(version ? { etag: version } : {}),
    ...(data ? { data } : {}),
  });
  return {
    async list({ from, to }) {
      const objects = await fetchCalendarObjects({
        calendar,
        timeRange: { start: widen(from, -1), end: widen(to, 1) },
        ...options,
      });
      return objects.filter(({ data }) => data).map(toFile);
    },
    async get(name) {
      const response = await options.fetch(urlOf(name), { headers: options.headers });
      check(response);
      const version = response.headers.get("etag");
      return { name, data: await response.text(), ...(version ? { version } : {}) };
    },
    create: async (name, data) =>
      check(await createCalendarObject({ calendar, iCalString: data, filename: encodeURIComponent(name), ...options })),
    replace: async (file, data) =>
      check(await updateCalendarObject({ calendarObject: toObject(file, data), ...options })),
    remove: async (file) => check(await deleteCalendarObject({ calendarObject: toObject(file), ...options })),
  };
}
