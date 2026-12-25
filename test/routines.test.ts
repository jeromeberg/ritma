import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import type { App } from "../src/server/app.ts";
import { changeRoutine, createRoutine, removeRoutine } from "../src/server/routines.ts";
import type { Script } from "../src/server/runtime/scripted.ts";
import { collectProblems } from "../src/server/problems.ts";
import { sendMessage } from "../src/server/threads/control.ts";
import { approveNext } from "./support/approve.ts";
import {
  chatOf,
  createDataDirectory,
  finishCall,
  isWorkThread,
  lastMessage,
  openTestApp,
  textsOf,
  until,
  writeFiles,
} from "./support/app.ts";
import { openSignedInServer } from "./support/server.ts";

const HOUR = 3_600_000;
const FILE = "agents/coder/routines.yaml";
const EXISTING = "# mine\nnews:\n  title: News # keep\n  schedule: 0 8 * * *\n  task: read it\n";
const NEW = {
  title: "News",
  task: "read more",
  schedule: "0 9 * * 1-5",
  on: null,
  model: null,
  enabled: true,
  report_to_chat: false,
};

async function openRoutines(t: TestContext, script: Script = () => finishCall()) {
  const clock = { now: Date.UTC(2026, 0, 10, 6) };
  const directory = createDataDirectory(t, { agents: { coder: {} }, secrets: { APP_PASSWORD: "demo" } });
  writeFiles(directory, { [FILE]: EXISTING });
  const { app } = await openTestApp(t, directory, script, { now: () => clock.now });
  const { call } = await openSignedInServer(t, app, "demo");
  return { app, clock, call, file: () => readFileSync(join(directory, FILE), "utf8") };
}

const threadsOf = (app: App) => app.store.threads.ofAgent("coder");

test("routines are created, changed and removed in the interface, and the file keeps its comments", async (t) => {
  const { app, call, file } = await openRoutines(t);
  const base = "/api/agents/coder/routines";
  const created = await call("POST", base, NEW);
  assert.deepEqual(JSON.parse(created.body), { id: "news-2" });
  assert.equal(file(), `${EXISTING}news-2:\n  title: News\n  schedule: 0 9 * * 1-5\n  task: read more\n`);

  assert.equal((await call("PATCH", `${base}/news`, { enabled: false, model: "scripted/test" })).status, 200);
  assert.equal(app.config.agents.get("coder")?.routines.news?.enabled, false);
  assert.match(file(), /# keep\n[^]*model: scripted\/test\n {2}enabled: false/);
  await call("PATCH", `${base}/news`, { enabled: true, model: null });
  assert.doesNotMatch(file(), /enabled|model/);

  assert.equal((await call("PATCH", `${base}/news`, { schedule: "often" })).status, 409);
  assert.equal((await call("PATCH", `${base}/news`, { model: "no/model" })).status, 409);
  assert.equal((await call("PATCH", `${base}/constructor`, { enabled: false })).status, 409);
  await call("DELETE", `${base}/news-2`);
  assert.equal(file(), EXISTING);
  await call("DELETE", `${base}/news`);
  await call("POST", base, NEW);
  assert.match(file(), /news:\n {2}title: News\n/);
});

test("run now starts a paused routine each time and leaves its schedule alone", async (t) => {
  const { app, call } = await openRoutines(t);
  await call("PATCH", "/api/agents/coder/routines/news", { enabled: false });
  const lastCheck = app.store.routineChecks.lastCheck("coder", "news");
  await call("POST", "/api/agents/coder/routines/news/run");
  await call("POST", "/api/agents/coder/routines/news/run");
  assert.deepEqual(
    threadsOf(app).map(({ title }) => title),
    ["News", "News"],
  );
  assert.equal(app.store.routineChecks.lastCheck("coder", "news"), lastCheck);
});

test("a routine posts its report in the main chat only when asked, and starts no run there", async (t) => {
  const prompts: string[] = [];
  const script: Script = (r) => {
    if (!isWorkThread(r)) return { text: "seen" };
    prompts.push(r.system);
    return finishCall("# Digest");
  };
  const { app, clock, call, file } = await openRoutines(t, script);
  const path = "/api/agents/coder/routines/news";
  const finished = (count: number) =>
    until("the threads are done", () => threadsOf(app).filter(({ status }) => status === "done").length === count);
  const chatTexts = () => textsOf(app, chatOf(app, "coder").id);
  await call("POST", `${path}/run`);
  await finished(1);
  assert.deepEqual(await chatTexts(), []);

  await call("PATCH", path, { report_to_chat: true });
  assert.match(file(), /report_to_chat: true/);
  await call("POST", `${path}/run`);
  await finished(2);
  clock.now += 24 * HOUR;
  await app.checkSchedule();
  await finished(3);
  const reports = await chatTexts();
  assert.equal(reports.length, 2);
  for (const report of reports) assert.match(report, /^Report from the thread "News" \(succeeded\)[^]*\n\n# Digest/);
  assert.deepEqual(
    prompts.map((prompt) => prompt.includes("The user reads your report")),
    [false, true, true],
  );

  await sendMessage(app, chatOf(app, "coder").id, "what is new?");
  await until("the agent answers once", async () => (await chatTexts()).filter((text) => text === "seen").length === 1);
  await call("PATCH", path, { report_to_chat: false });
  assert.equal(file(), EXISTING);
});

test("resuming or recreating a routine never runs the times it missed", async (t) => {
  const { app, clock, call } = await openRoutines(t);
  const path = "/api/agents/coder/routines";
  await call("PATCH", `${path}/news`, { enabled: false });
  for (let day = 0; day < 3; day++) {
    clock.now += 24 * HOUR;
    await app.checkSchedule();
  }
  await call("PATCH", `${path}/news`, { enabled: true });
  await app.checkSchedule();
  assert.equal(threadsOf(app).length, 0);

  await call("DELETE", `${path}/news`);
  await app.checkSchedule();
  clock.now += 24 * HOUR;
  await call("POST", path, { ...NEW, schedule: "0 8 * * *" });
  await app.checkSchedule();
  assert.equal(threadsOf(app).length, 0);
  clock.now += 24 * HOUR;
  await app.checkSchedule();
  assert.equal(threadsOf(app).length, 1);
});

test("an agent saves a routine only after approval, even when a rule allows everything", async (t) => {
  const requests: Record<string, object> = {
    create: { title: "Tidy up", task: "clean", days: ["saturday", "sunday"], time: "10:30", report_to_chat: true },
    pause: { id: "news", enabled: false },
    move: { id: "news", time: "07:15" },
  };
  const script: Script = (r) => {
    const { role, text } = lastMessage(r);
    if (isWorkThread(r) || role === "toolResult") return { text: "ok" };
    return { calls: [{ name: "save_routine", arguments: requests[text]! as Record<string, unknown> }] };
  };
  const { app } = await openRoutines(t, script);
  await app.config.editFile("coder", "agent.yaml", (text) => `${text}permissions:\n  "*": allow\n`, "user");
  const chat = chatOf(app, "coder");
  const approve = async (text: string, answers: number) => {
    await sendMessage(app, chat.id, text);
    const approval = await approveNext(app);
    await until(
      "it ends",
      async () => (await textsOf(app, chat.id)).filter((each) => each === "ok").length === answers,
    );
    return approval.detail;
  };
  assert.equal(
    await approve("create", 1),
    "Create a routine\nTitle: Tidy up\nWeekends at 10:30\nTask: clean\nPosts its report in the main chat",
  );
  assert.equal(await approve("pause", 2), "Change the routine news\nPaused");
  await approve("move", 3);
  const { routines } = app.config.agents.get("coder")!;
  assert.equal(routines["tidy-up"]?.schedule, "30 10 * * 0,6");
  assert.equal(routines["tidy-up"]?.report_to_chat, true);
  assert.deepEqual(
    [routines.news?.enabled, routines.news?.schedule, routines.news?.task],
    [false, "15 7 * * *", "read it"],
  );
});

test("a routine starts on a schedule or on an event, never both or neither", async (t) => {
  const { app, clock, call, file } = await openRoutines(t);
  const base = "/api/agents/coder/routines";
  const onEvent = { schedule: null, on: "mail/received" };
  assert.equal((await call("POST", base, { ...NEW, title: "Mail", ...onEvent })).status, 200);
  assert.equal(file(), `${EXISTING}mail:\n  title: Mail\n  on: mail/received\n  task: read more\n`);
  assert.equal((await call("PATCH", `${base}/news`, onEvent)).status, 200);
  assert.doesNotMatch(file(), /schedule/);
  assert.equal((await call("PATCH", `${base}/news`, { schedule: "0 8 * * *" })).status, 409);
  assert.equal((await call("PATCH", `${base}/news`, { on: null })).status, 409);
  assert.equal((await call("PATCH", `${base}/news`, { on: "mail" })).status, 409);
  const stuck = () =>
    collectProblems(app)
      .filter(({ path }) => path === FILE)
      .map(({ message }) => message);
  assert.equal(stuck().length, 2);
  assert.match(stuck()[0]!, /news waits for mail\/received/);
  clock.now += 48 * HOUR;
  await app.checkSchedule();
  assert.equal(threadsOf(app).length, 0);
  await call("PATCH", `${base}/news`, { schedule: "0 8 * * *", on: null });
  await call("PATCH", `${base}/mail`, { enabled: false });
  assert.deepEqual(stuck(), []);
});

test("an agent can give a routine that waits for an event a time instead", async (t) => {
  const script: Script = (r) =>
    isWorkThread(r) || lastMessage(r).role === "toolResult"
      ? { text: "ok" }
      : { calls: [{ name: "save_routine", arguments: { id: "news", days: ["monday"], time: "07:15" } }] };
  const { app } = await openRoutines(t, script);
  await changeRoutine(app, "coder", "news", { schedule: null, on: "mail/received" });
  await sendMessage(app, chatOf(app, "coder").id, "move it");
  await approveNext(app);
  const news = await until("it is saved", () =>
    app.config.agents.get("coder")!.routines.news?.schedule ? app.config.agents.get("coder")!.routines.news : undefined,
  );
  assert.deepEqual([news.schedule, news.on], ["15 7 * * 1", undefined]);
});

test("a routine with a number as its id can be changed, and its id is not used twice", async (t) => {
  const directory = createDataDirectory(t, { agents: { coder: {} } });
  writeFiles(directory, {
    "agents/coder/routines.yaml": '2024:\n  title: Year\n  schedule: "0 8 * * *"\n  task: Hello\n',
  });
  const { app } = await openTestApp(t, directory, () => ({ text: "ok" }));
  await changeRoutine(app, "coder", "2024", { title: "The year" });
  assert.equal(app.config.agents.get("coder")?.routines["2024"]?.title, "The year");
  assert.notEqual(
    await createRoutine(app, "coder", {
      title: "2024",
      schedule: "0 9 * * *",
      on: null,
      task: "Bye",
      model: null,
      enabled: true,
      report_to_chat: false,
    }),
    "2024",
  );
  await removeRoutine(app, "coder", "2024");
  assert.deepEqual(
    Object.values(app.config.agents.get("coder")!.routines).map(({ title }) => title),
    ["2024"],
  );
});
