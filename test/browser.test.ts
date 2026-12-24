import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test, type TestContext } from "node:test";
import type { App } from "../src/server/app.ts";
import type { UserInput } from "../src/server/live/userInput.ts";
import type { Script, ScriptedRequest } from "../src/server/runtime/scripted.ts";
import { sendMessage } from "../src/server/threads/control.ts";
import { docker } from "./support/docker.ts";
import { captureConsole, readState } from "./support/traces.ts";
import { approveNext } from "./support/approve.ts";
import { chatOf, createDataDirectory, lastMessage, openTestApp, textsOf, until } from "./support/app.ts";

const NAME = "Zebulon Quartz";
const PASSWORD = "hunter2-Xylophone";
const FORM_SERVER = `
const form = '<title>Order</title><h1>Order</h1><form action=/done><label>City <input name=city></label><label>Name <input name=name></label><label>Password <input name=password type=password></label><button>Send</button></form>';
require("node:http").createServer((request, response) => {
  const url = new URL(request.url, "http://form");
  response.setHeader("content-type", "text/html");
  response.end(url.pathname === "/done" ? "<title>Done</title><p>City " + url.searchParams.get("city") + "</p><p>Thanks " + url.searchParams.get("name") + "</p><a href=/next>Continue</a>" : url.pathname === "/next" ? "<h1>Finished</h1>" : form);
}).listen(8080);`;

function refOf(request: ScriptedRequest, role: string, name: string): string {
  const views = request.messages
    .map((message) => message.text)
    .filter((text) => text.includes("[ref=") || text.includes("ref=e"));
  return new RegExp(`${role} "${name}" \\[.*?ref=(e\\d+)`).exec(views.at(-1) ?? "")?.[1] ?? "e999";
}

const actOn = (request: ScriptedRequest, action: string, role: string, name: string, text?: string) => ({
  calls: [
    {
      name: "browser_act",
      arguments: { action, ref: refOf(request, role, name), ...(text === undefined ? {} : { text }) },
    },
  ],
});

const script: Script = (request) => {
  const last = lastMessage(request);
  if (last.text === "open the form")
    return { calls: [{ name: "browser_open", arguments: { url: "http://form:8080/" } }] };
  if (last.text === "fill the city") return actOn(request, "fill", "textbox", "City", "Paris");
  if (last.text === "go on") return actOn(request, "click", "link", "Continue");
  if (last.text === "look") return { calls: [{ name: "browser_screenshot", arguments: {} }] };
  return { text: last.role === "toolResult" ? `saw: ${last.text}` : "ok" };
};

async function openBrowserApp(t: TestContext, requests: ScriptedRequest[]) {
  const directory = createDataDirectory(t, { agents: { surfer: { tools: ["browser"] } } });
  const recording: Script = (request, signal) => {
    requests.push(request);
    return script(request, signal);
  };
  const { app, close } = await openTestApp(t, directory, recording);
  const network = await app.containers.startBrowser("surfer", app.config.global.limits.container);
  const form = docker(
    "run",
    "--detach",
    "--rm",
    "--network",
    network,
    "--network-alias",
    "form",
    "ritma-agent",
    "node",
    "-e",
    FORM_SERVER,
  );
  const closeAll = async () => {
    execFileSync("docker", ["rm", "--force", form], { stdio: "ignore" });
    await close();
  };
  t.after(async () => {
    await closeAll();
    docker("volume", "rm", `ritma-${app.containers.instance}-surfer_browser`);
  });
  return { app, directory, close: closeAll };
}

function typing(text: string): UserInput[] {
  return [...text].map((key) => ({ type: "key", key, code: "", keyCode: 0, text: key, modifiers: 0 }));
}
const special = (key: string, keyCode: number, text?: string): UserInput => ({
  type: "key",
  key,
  code: key,
  keyCode,
  modifiers: 0,
  ...(text ? { text } : {}),
});

function ask(app: App) {
  const chat = chatOf(app, "surfer");
  const waitForReply = (from: number) =>
    until(
      "the agent answers",
      async () => (await textsOf(app, chat.id)).slice(from).find((text) => text.startsWith("saw: ")),
      60_000,
    );
  return async (text: string, whileWaiting?: () => Promise<void>) => {
    const from = (await textsOf(app, chat.id)).length;
    await sendMessage(app, chat.id, text);
    await whileWaiting?.();
    return waitForReply(from);
  };
}

const approve = (app: App, expected: RegExp) => async () => void (await approveNext(app, expected));

test("I take over a form the agent started, finish it, and nothing I typed leaves the browser", async (t) => {
  const logged = captureConsole(t);
  const requests: ScriptedRequest[] = [];
  const { app, directory, close } = await openBrowserApp(t, requests);
  const say = ask(app);
  const browser = app.browsers.of("surfer");

  assert.match(await say("open the form"), /textbox "Name"/);
  assert.match(
    await say("fill the city", approve(app, /^fill "Paris" textbox "City" on http:\/\/form:8080\/$/)),
    /textbox "City" .*: Paris/,
  );
  assert.throws(() => browser.enter(typing("x")), /Take control/);

  await browser.takeControl();
  let frames = 0;
  const view = await browser.watch({
    onFrame: (_frame, shown) => {
      frames++;
      shown();
    },
    onUrl: () => undefined,
    onClose: () => undefined,
  });
  await until("I see the page", () => frames > 0);
  let answered = false;
  const blocked = say("go on", async () => undefined).then((reply) => {
    answered = true;
    return reply;
  });
  browser.enter([
    special("Tab", 9),
    ...typing(NAME),
    special("Tab", 9),
    ...typing(PASSWORD),
    special("Enter", 13, "\r"),
  ]);
  await new Promise((resolve) => setTimeout(resolve, 1_500));
  assert.equal(answered, false);
  view.close();
  await approve(app, /click/)();
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.equal(answered, false, "the agent must wait while I am in control");
  await browser.returnControl();

  const fresh = await blocked;
  assert.match(fresh, /not performed[\s\S]*City Paris[\s\S]*Thanks[\s\S]*link "Continue"/);
  assert.match(fresh, /hidden: typed by the user/);
  assert.match(await say("look"), /shows text the user typed privately/);
  assert.match(await say("go on", approve(app, /^click link "Continue"/)), /Finished/);
  assert.match(await say("look"), /Screenshot of the current page/);

  await browser.takeControl();
  const container = `ritma-${app.containers.instance}-surfer_browser`;
  await until("the relay runs", () => docker("top", container).includes("relay.js"));
  docker("exec", container, "pkill", "-f", "relay.js");
  await until("control is back when the connection is lost", () => browser.state().control === "agent");
  assert.match(await say("look"), /user controlled/);

  await app.config.editFile("surfer", "agent.yaml", (text) => text.replace("- browser", "- web_fetch"), "user");
  await until(
    "the browser ends with its tool",
    () => docker("ps", "--all", "--quiet", "--filter", `name=${container}`) === "",
  );

  await close();
  const everything = [...readState(directory), JSON.stringify(requests), ...logged].join("\n");
  assert.match(everything, /Paris/);
  for (const secret of [NAME, PASSWORD, "Zebulon", "Zebulon+Quartz", "Zebulon%20Quartz", "hunter2"])
    assert.ok(!everything.includes(secret), secret);
});
