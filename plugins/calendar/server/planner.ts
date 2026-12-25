import { rmSync } from "node:fs";
import { join } from "node:path";
import type {
  AccountKind,
  CalendarSettings,
  EventContent,
  EventEntry,
  EventList,
  Overview,
  Scope,
} from "../shared/protocol.ts";
import { createMemory } from "../../common/server/memory.ts";
import { type EventRef, parseEventId, writeEventId } from "./eventId.ts";
import { readFile } from "./ics/calendarFile.ts";
import { changeFile, createFile, removeOccurrence } from "./ics/changeEvent.ts";
import { findOccurrence, type Occurrence, occurrencesIn, type Range } from "./ics/occurrences.ts";
import { isKnownZone, zoneOf } from "./ics/zones.ts";
import { type Calendar, newId, openRegistry } from "./registry.ts";
import { type Account, checkServer, type Connection, ICLOUD, openConnection } from "./stores/caldavAccount.ts";
import { openCaldavStore } from "./stores/caldavStore.ts";
import { openLocalStore } from "./stores/localStore.ts";
import type { Store, StoredFile } from "./stores/store.ts";

export type Planner = ReturnType<typeof openPlanner>;
type AccountSettings = { kind: AccountKind; user: string; server: string; password: string };

const CALENDARS_STAY_FRESH_MS = 2 * 60_000;
const MAX_REMEMBERED_LISTS = 30;

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function openPlanner(folder: string) {
  const registry = openRegistry(join(folder, "calendars.json"));
  const connections = new Map<string, Connection>();
  const problems = new Map<string, string>();
  const refreshedAt = new Map<string, number>();
  const shownEvents = createMemory<EventList>(MAX_REMEMBERED_LISTS);
  const folderOf = (id: string) => join(folder, "events", id);
  const zone = () => zoneOf(registry.timeZone());

  const connectionOf = (account: Account): Connection => {
    const connection = connections.get(account.id) ?? openConnection(account);
    connections.set(account.id, connection);
    return connection;
  };
  const storeOf = ({ id, account, url }: Calendar): Store => {
    if (account === null) return openLocalStore(folderOf(id));
    return openCaldavStore(connectionOf(registry.accounts().find((each) => each.id === account)!), url!);
  };
  const toEntry = (calendar: string, name: string, { key, ...occurrence }: Occurrence): EventEntry => ({
    ...occurrence,
    calendar,
    id: writeEventId({ calendar, name, key }),
  });
  const read = (calendar: string, { name, data }: StoredFile, range: Range): EventEntry[] => {
    try {
      return occurrencesIn(readFile(data), range, zone()).map((occurrence) => toEntry(calendar, name, occurrence));
    } catch {
      return [];
    }
  };
  const open = async ({ calendar, name, key }: EventRef) => {
    const store = storeOf(registry.calendar(calendar));
    const file = await store.get(name);
    const { place: _, ...occurrence } = findOccurrence(readFile(file.data), key, zone());
    return { store, file, entry: toEntry(calendar, name, occurrence) };
  };
  const openForChange = async (ref: EventRef, scope: Scope) => {
    const opened = await open(ref);
    if (opened.entry.guests > 0)
      throw new Error(
        "This event has guests. Change it in your calendar app, because the guests may get a message about it.",
      );
    if (scope === "this" && ref.key === null && opened.entry.repeat)
      throw new Error("This event repeats. Give the id of one of its dates, or change all of them.");
    return opened;
  };
  const isFresh = ({ id }: Account) => Date.now() - (refreshedAt.get(id) ?? 0) < CALENDARS_STAY_FRESH_MS;
  const refreshAccount = async (account: Account) => {
    try {
      registry.updateRemote(account.id, await connectionOf(account).calendars());
      problems.delete(account.id);
      refreshedAt.set(account.id, Date.now());
    } catch (error) {
      problems.set(account.id, messageOf(error));
    }
  };

  const shownCalendars = () => registry.calendars().filter(({ isHidden }) => !isHidden);
  const list = async (calendars: Calendar[], range: Range): Promise<EventList> => {
    const results = await Promise.allSettled(
      calendars.map(async (calendar) =>
        (await storeOf(calendar).list(range)).flatMap((file) => read(calendar.id, file, range)),
      ),
    );
    const failures = results.flatMap((result, index) =>
      result.status === "rejected" ? [`${calendars[index]!.name}: ${messageOf(result.reason)}`] : [],
    );
    const events = results.flatMap((result) => (result.status === "fulfilled" ? result.value : []));
    return { events: events.sort((one, other) => one.start.localeCompare(other.start)), problems: failures };
  };

  return {
    registry,
    async refresh(): Promise<void> {
      await Promise.all(
        registry
          .accounts()
          .filter((account) => !isFresh(account))
          .map(refreshAccount),
      );
    },
    overview(timeZone: string): Overview {
      registry.setTimeZone(isKnownZone(timeZone) ? timeZone : "UTC");
      return {
        calendars: registry.calendars().map(({ url: _, ...calendar }) => calendar),
        accounts: registry
          .accounts()
          .map(({ password: _, ...account }) => ({ ...account, problem: problems.get(account.id) ?? null })),
      };
    },
    async connect({ kind, user, server, password }: AccountSettings): Promise<void> {
      const account: Account = { id: newId(), kind, user, password, server: kind === "icloud" ? ICLOUD : server };
      checkServer(account);
      if (registry.accounts().some((each) => each.user === user && each.server === account.server))
        throw new Error(`${user} is already connected.`);
      const found = await connectionOf(account).calendars();
      registry.addAccount(account);
      registry.updateRemote(account.id, found);
      refreshedAt.set(account.id, Date.now());
    },
    disconnect(id: string) {
      registry.removeAccount(id);
      connections.delete(id);
      problems.delete(id);
      refreshedAt.delete(id);
    },
    saveCalendar({ id, name, color, access }: CalendarSettings): string {
      if (!id) return registry.addCalendar({ name, color, access }).id;
      const isLocal = registry.calendar(id).account === null;
      registry.changeCalendar(id, { color, access, ...(isLocal ? { name } : {}) });
      return id;
    },
    removeCalendar(id: string) {
      if (registry.calendar(id).account !== null)
        throw new Error("Remove this calendar in the app that it comes from.");
      registry.removeCalendar(id);
      rmSync(folderOf(id), { recursive: true, force: true });
    },
    async listShown(range: Range): Promise<EventList> {
      return shownEvents.set(JSON.stringify(range), await list(shownCalendars(), range));
    },
    rememberedList(range: Range): EventList | undefined {
      const shown = new Set(shownCalendars().map(({ id }) => id));
      const known = shownEvents.get(JSON.stringify(range));
      return known && { ...known, events: known.events.filter(({ calendar }) => shown.has(calendar)) };
    },
    list,
    event: async (id: string): Promise<EventEntry> => (await open(parseEventId(id))).entry,
    async create(calendar: string, content: EventContent): Promise<EventEntry> {
      const { uid, data } = createFile(content, zone());
      const name = `${uid}.ics`;
      await storeOf(registry.calendar(calendar)).create(name, data);
      const file = readFile(data);
      const { place: _, ...occurrence } = findOccurrence(file, null, zone());
      return toEntry(calendar, name, occurrence);
    },
    async change(id: string, scope: Scope, change: Partial<EventContent>): Promise<void> {
      const ref = parseEventId(id);
      const { store, file, entry } = await openForChange(ref, scope);
      const content = {
        title: entry.title,
        start: entry.start,
        end: entry.end,
        isAllDay: entry.isAllDay,
        location: entry.location,
        notes: entry.notes,
        repeat: entry.repeat,
        ...change,
      };
      await store.replace(file, changeFile(file.data, ref.key, scope, content, zone()));
    },
    async remove(id: string, scope: Scope): Promise<void> {
      const ref = parseEventId(id);
      const { store, file } = await openForChange(ref, scope);
      const rest = ref.key !== null && scope === "this" ? removeOccurrence(file.data, ref.key, zone()) : undefined;
      await (rest ? store.replace(file, rest) : store.remove(file));
    },
  };
}
