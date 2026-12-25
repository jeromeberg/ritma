import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import type {
  CalendarSettings,
  EventContent,
  EventEntry,
  EventList,
  Overview,
} from "../plugins/calendar/shared/protocol.ts";
import { caldavServer } from "./support/caldavServer.ts";
import { pluginHarness, type PluginServer } from "./support/pluginServer.ts";

const { network, addCalendar, put, read } = caldavServer();
const { start } = pluginHarness("calendar");
const as = (agent: string) => ({ "ritma/agent": agent });
const MARCH = { from: "2026-03-01", to: "2026-04-01" };
const LUNCH: EventContent = {
  title: "Lunch",
  start: "2026-03-10T11:00:00.000Z",
  end: "2026-03-10T12:00:00.000Z",
  isAllDay: false,
  location: "River",
  notes: "",
  repeat: null,
};

const overview = ({ screen }: PluginServer) => screen<Overview>("screen_overview", { timeZone: "Europe/Berlin" });
const eventsIn = async ({ screen }: PluginServer, range = MARCH) =>
  (await screen<EventList>("screen_events", range)).events;
const idIn = (list: string, title: string) =>
  list
    .split("\n- ")
    .find((entry) => entry.includes(title))!
    .match(/id: (.+)/)![1]!;

async function open(t: TestContext, options: { volume?: string; network?: string } = {}): Promise<PluginServer> {
  const plugin = await start(t, options);
  await overview(plugin);
  return plugin;
}

async function newCalendar({ screen }: PluginServer, settings: Partial<CalendarSettings> = {}): Promise<string> {
  return (
    await screen<{ id: string }>("screen_save_calendar", {
      settings: { name: "Home", color: "#2b62d9", access: {}, ...settings },
    })
  ).id;
}

const connect = (plugin: PluginServer) =>
  plugin.screen("screen_connect", { kind: "caldav", user: "ada", server: "http://localhost:5232", password: "secret" });

test("an agent plans in local time, with whole days, repeats and searches", async (t) => {
  const plugin = await open(t);
  await newCalendar(plugin, { access: { alice: "edit" } });
  const use = (name: string, input: object = {}) => plugin.text(name, input, as("alice"));
  assert.match(
    await use("list_calendars"),
    /in Europe\/Berlin\. All times are in this time zone\.\n- Home: you can view and change it/,
  );

  assert.match(
    await use("create_event", {
      calendar: "home",
      title: "Dentist",
      start: "2026-03-30T09:00",
      location: "Main street 4",
    }),
    /2026-03-30T09:00 to 10:00: Dentist\n {2}calendar: Home\n {2}place: Main street 4/,
  );
  await use("create_event", { calendar: "Home", title: "Trip", start: "2026-03-20", end: "2026-03-22" });
  await use("create_event", {
    calendar: "Home",
    title: "Choir",
    start: "2026-03-05T19:00",
    end: "2026-03-05T21:00",
    repeat: { every: "week", weekdays: ["TH"], until: "2026-03-19" },
  });
  const list = await use("list_events", { from: "2026-03-01", to: "2026-03-31" });
  assert.deepEqual(list.match(/^- .+$/gm), [
    "- 2026-03-05T19:00 to 21:00: Choir",
    "- 2026-03-12T19:00 to 21:00: Choir",
    "- 2026-03-19T19:00 to 21:00: Choir",
    "- 2026-03-20 to 2026-03-22, all day: Trip",
    "- 2026-03-30T09:00 to 10:00: Dentist",
  ]);
  assert.match(list, /repeats every week on TH until 2026-03-19/);
  assert.match(
    await use("list_events", { from: "2026-03-01", to: "2026-03-31", search: "MAIN" }),
    /^Events .+\n- .+Dentist\n(?!- )/,
  );

  await use("change_event", { event: idIn(list, "Dentist"), start: "2026-03-31T14:00" });
  await use("change_event", { event: idIn(list, "Trip"), start: "2026-03-21" });
  await use("change_event", { event: idIn(list, "2026-03-12"), title: "Concert", end: "2026-03-12T23:00" });
  await use("delete_event", { event: idIn(list, "2026-03-19T19") });
  assert.deepEqual((await use("list_events", { from: "2026-03-01", to: "2026-03-31" })).match(/^- .+$/gm), [
    "- 2026-03-05T19:00 to 21:00: Choir",
    "- 2026-03-12T19:00 to 23:00: Concert",
    "- 2026-03-21 to 2026-03-23, all day: Trip",
    "- 2026-03-31T14:00 to 15:00: Dentist",
  ]);
  await use("delete_event", { event: idIn(list, "Choir"), apply_to: "all" });
  assert.equal(
    await use("list_events", { from: "2026-03-01", to: "2026-03-19" }),
    "No events from 2026-03-01 to 2026-03-19.",
  );
  assert.match(
    await plugin.failure("create_event", { calendar: "Home", title: "x", start: "2026-03-30 09:00" }, as("alice")),
    /Write the time/,
  );
  assert.match(
    await plugin.failure(
      "create_event",
      { calendar: "Home", title: "x", start: "2026-03-30T09:00", end: "2026-03-30T08:00" },
      as("alice"),
    ),
    /ends before it starts/,
  );
});

test("an agent sees and changes only the calendars it was given", async (t) => {
  const plugin = await open(t);
  const shared = await newCalendar(plugin, { name: "Shared", access: { alice: "edit", bob: "view" } });
  await newCalendar(plugin, { name: "Private" });
  const { id } = await plugin.screen<EventEntry>("screen_create_event", { calendar: shared, content: LUNCH });
  const range = { from: "2026-03-01", to: "2026-03-31" };
  assert.match(await plugin.text("list_events", range, as("bob")), /Lunch/);
  assert.match(await plugin.text("list_calendars", {}, as("bob")), /- Shared: you can only view it, id [a-f0-9]+$/);
  assert.match(
    await plugin.failure("create_event", { calendar: "Shared", title: "x", start: "2026-03-30" }, as("bob")),
    /only view this calendar/,
  );
  assert.match(await plugin.failure("change_event", { event: id, title: "x" }, as("bob")), /only view this calendar/);
  assert.match(await plugin.failure("delete_event", { event: id }, as("bob")), /only view this calendar/);
  assert.match(
    await plugin.failure("list_events", { calendar: "Private" }, as("bob")),
    /cannot use the calendar Private\. You can use: Shared$/,
  );
  assert.match(await plugin.failure("list_events", {}, as("carol")), /cannot use any calendar yet/);
  assert.match(
    await plugin.failure("change_event", { event: id, title: "x" }, as("carol")),
    /cannot use the calendar of this event/,
  );
  assert.match(await plugin.failure("list_calendars", {}), /Only agents can use this tool/);
  assert.match(
    await plugin.failure("delete_event", { event: `${shared}/..%2F..%2Fcalendars.json` }, as("alice")),
    /no longer in the calendar/,
  );
  const { tools } = await plugin.client.listTools();
  for (const { name, _meta } of tools)
    assert.deepEqual(
      (_meta!.ui as { visibility: string[] }).visibility,
      [name.startsWith("screen_") ? "app" : "model"],
      name,
    );
});

test("calendars stay after a restart, and hidden ones show no events", async (t) => {
  const plugin = await open(t);
  const id = await newCalendar(plugin);
  await plugin.screen("screen_create_event", { calendar: id, content: LUNCH });
  await plugin.close();
  const again = await open(t, { volume: plugin.volume });
  assert.deepEqual(
    (await eventsIn(again)).map(({ title, location }) => [title, location]),
    [["Lunch", "River"]],
  );
  await again.screen("screen_show_calendar", { id, isHidden: true });
  assert.deepEqual(await eventsIn(again), []);
  await again.screen("screen_remove_calendar", { id });
  assert.deepEqual((await overview(again)).calendars, []);
  assert.equal(again.inVolume("ls", "/data/events").trim(), "");
});

test("calendars of a CalDAV server are read and changed there", async (t) => {
  addCalendar("family", "Family");
  addCalendar("todo", "Reminders", "VTODO");
  put("family/yoga.ics", [
    "BEGIN:VEVENT",
    "UID:yoga",
    "DTSTAMP:20260101T000000Z",
    "DTSTART;TZID=Europe/Berlin:20260303T180000",
    "DTEND;TZID=Europe/Berlin:20260303T190000",
    "RRULE:FREQ=WEEKLY;COUNT=3",
    "SUMMARY:Yoga",
    "X-PHONE:keep",
    "END:VEVENT",
  ]);
  put("family/party.ics", [
    "BEGIN:VEVENT",
    "UID:party",
    "DTSTAMP:20260101T000000Z",
    "DTSTART;VALUE=DATE:20260328",
    "SUMMARY:Party",
    "ORGANIZER:mailto:ada@example.com",
    "ATTENDEE:mailto:bob@example.com",
    "END:VEVENT",
  ]);
  const plugin = await open(t, { network });
  assert.match(
    await plugin.failure("screen_connect", {
      kind: "caldav",
      user: "ada",
      server: "http://localhost:5232",
      password: "wrong",
    }),
    /localhost refused the sign-in for ada/,
  );
  assert.match(
    await plugin.failure("screen_connect", {
      kind: "caldav",
      user: "ada",
      server: "http://example.com",
      password: "secret",
    }),
    /begins with https/,
  );
  await connect(plugin);
  const { calendars, accounts } = await overview(plugin);
  assert.deepEqual(
    calendars.map(({ name, color, access }) => [name, color, access]),
    [["Family", "#ff2968", {}]],
  );
  assert.doesNotMatch(JSON.stringify(accounts), /secret/);

  const [first, second, , party] = await eventsIn(plugin);
  assert.deepEqual(
    [first!.title, first!.start, party!.title, party!.start, party!.end],
    ["Yoga", "2026-03-03T17:00:00.000Z", "Party", "2026-03-28", "2026-03-29"],
  );
  await plugin.screen("screen_change_event", { id: second!.id, scope: "this", change: { title: "Yoga with Eve" } });
  await plugin.screen("screen_change_event", {
    id: first!.id,
    scope: "all",
    change: { start: "2026-03-04T17:00:00.000Z", end: "2026-03-04T18:30:00.000Z" },
  });
  const stored = read("family/yoga.ics");
  assert.match(stored, /X-PHONE:keep/);
  assert.match(stored, /DTSTART;TZID=Europe\/Berlin:20260304T180000/);
  assert.match(stored, /SUMMARY:Yoga with Eve/);
  assert.match(
    await plugin.failure("screen_change_event", { id: party!.id, scope: "all", change: { title: "x" } }),
    /has guests/,
  );
  assert.match(await plugin.failure("screen_delete_event", { id: party!.id, scope: "all" }), /has guests/);

  const created = await plugin.screen<EventEntry>("screen_create_event", {
    calendar: calendars[0]!.id,
    content: LUNCH,
  });
  assert.match(read(`family/${created.id.split("/")[1]}`), /SUMMARY:Lunch/);
  await plugin.screen("screen_delete_event", { id: created.id, scope: "all" });
  assert.deepEqual(
    (await eventsIn(plugin)).map(({ title }) => title),
    ["Yoga", "Yoga with Eve", "Yoga", "Party"],
  );

  await plugin.screen("screen_disconnect", { id: accounts[0]!.id });
  assert.deepEqual(await overview(plugin), { calendars: [], accounts: [] });
  assert.match(read("family/yoga.ics"), /Yoga/);
});

test("the page gets the events it saw last at once, and every reload shows what changed on the server", async (t) => {
  const event = (title: string) => [
    "BEGIN:VEVENT",
    "UID:walk",
    "DTSTAMP:20260101T000000Z",
    "DTSTART:20260306T100000Z",
    "DTEND:20260306T110000Z",
    `SUMMARY:${title}`,
    "END:VEVENT",
  ];
  addCalendar("walks", "Walks");
  put("walks/walk.ics", event("Walk"));
  const plugin = await open(t, { network });
  await connect(plugin);
  const { calendars } = await overview(plugin);
  const recalled = async () =>
    (await plugin.screen<{ remembered: EventList | null }>("screen_events", { ...MARCH, onlyRemembered: true }))
      .remembered;
  const titles = (events: EventEntry[] | undefined) =>
    events?.map(({ title }) => title).filter((title) => /walk/i.test(title));
  assert.equal(await recalled(), null);
  assert.deepEqual(titles(await eventsIn(plugin)), ["Walk"]);
  assert.deepEqual(titles((await recalled())?.events), ["Walk"]);

  put("walks/walk.ics", event("Long walk"));
  assert.deepEqual(titles(await eventsIn(plugin)), ["Long walk"]);
  const { id } = calendars.find(({ name }) => name === "Walks")!;
  await plugin.screen("screen_show_calendar", { id, isHidden: true });
  assert.deepEqual(titles((await recalled())?.events), []);
});

test("without a connection the other calendars still work", async (t) => {
  const plugin = await open(t, { network });
  await connect(plugin);
  const home = await newCalendar(plugin);
  await plugin.screen("screen_create_event", { calendar: home, content: LUNCH });
  await plugin.close();
  const offline = await open(t, { volume: plugin.volume });
  const { accounts } = await overview(offline);
  assert.match(accounts[0]!.problem!, /localhost cannot be reached/);
  const { events, problems } = await offline.screen<EventList>("screen_events", MARCH);
  assert.deepEqual(
    events.map(({ title }) => title),
    ["Lunch"],
  );
  assert.ok(problems.length > 0 && problems.every((problem) => /cannot be reached/.test(problem)));
});
