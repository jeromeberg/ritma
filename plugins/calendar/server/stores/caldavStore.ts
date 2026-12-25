import {
  calendarQuery,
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

const inUtc = (time: string) => `${time.slice(0, 19).replace(/[-:]/g, "")}Z`;
const eventsWithin = (start: string, end: string) => [
  {
    "comp-filter": {
      _attributes: { name: "VCALENDAR" },
      "comp-filter": {
        _attributes: { name: "VEVENT" },
        "time-range": { _attributes: { start: inUtc(start), end: inUtc(end) } },
      },
    },
  },
];

function versionOf(tag: unknown): string | undefined {
  const { _cdata, _text } = (typeof tag === "object" && tag ? tag : { _text: tag }) as Record<string, unknown>;
  const text = _cdata ?? _text;
  return text === undefined || text === null ? undefined : String(text);
}

export function openCaldavStore({ options, remembered }: Connection, url: string): Store {
  const calendar = { url };
  const urlOf = (name: string) => new URL(encodeURIComponent(name), url).href;
  const toObject = ({ name, version }: StoredFile, data?: string): DAVCalendarObject => ({
    url: urlOf(name),
    ...(version ? { etag: version } : {}),
    ...(data ? { data } : {}),
  });
  const versionsWithin = async (start: string, end: string) => {
    const found = await calendarQuery({
      url,
      props: { "d:getetag": {} },
      filters: eventsWithin(start, end),
      depth: "1",
      ...options,
    });
    return new Map(
      found.flatMap(({ href, props }): [string, string | undefined][] =>
        href?.endsWith(".ics") ? [[new URL(href, url).href, versionOf(props?.getetag)]] : [],
      ),
    );
  };
  const fetchObjects = async (objectUrls: string[]) => {
    if (objectUrls.length === 0) return [];
    const objects = await fetchCalendarObjects({ calendar, objectUrls, ...options });
    return objects.map((object) => remembered.set(object.url, object));
  };
  return {
    async list({ from, to }) {
      const versions = await versionsWithin(widen(from, -1), widen(to, 1));
      const known = [...versions].flatMap(([address, version]) => {
        const object = remembered.get(address);
        return version !== undefined && object?.etag === version ? [object] : [];
      });
      const knownUrls = new Set(known.map(({ url }) => url));
      const changed = await fetchObjects([...versions.keys()].filter((address) => !knownUrls.has(address)));
      return [...known, ...changed].filter(({ data }) => data).map(toFile);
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
