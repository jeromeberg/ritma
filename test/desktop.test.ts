import assert from "node:assert/strict";
import { test } from "node:test";
import { createDesktopSessions } from "../src/server/desktop/sessions.ts";
import { keyCombination, toDesktopSteps } from "../src/server/desktop/input.ts";
import type { Script, ScriptedRequest } from "../src/server/runtime/scripted.ts";
import { sendMessage } from "../src/server/threads/control.ts";
import { runAs } from "./support/shell.ts";
import { captureConsole, readState } from "./support/traces.ts";
import { approveNext } from "./support/approve.ts";
import { chatOf, createDataDirectory, lastMessage, openTestApp, textsOf, until } from "./support/app.ts";
import { docker, removeComputer } from "./support/docker.ts";
import { openSignedInServer } from "./support/server.ts";

const SECRET = 'Zebulon é "Quartz" -x';

const script: Script = (request) => {
  const last = lastMessage(request);
  if (last.role === "toolResult") return { text: `saw: ${last.text}` };
  if (last.text === "look") return { calls: [{ name: "desktop_screenshot", arguments: {} }] };
  if (last.text === "type")
    return { calls: [{ name: "desktop_act", arguments: { action: "type", text: "agent-text" } }] };
  return { text: "ok" };
};

test("keys and the mouse become desktop input", () => {
  const mouse = {
    type: "mouse",
    x: 5,
    y: 6,
    button: "right",
    clickCount: 1,
    deltaX: 0,
    deltaY: 0,
    modifiers: 0,
  } as const;
  const key = (name: string, modifiers = 0) =>
    toDesktopSteps({ type: "key", key: name, code: "", keyCode: 0, modifiers });
  assert.deepEqual(toDesktopSteps({ ...mouse, action: "mousePressed" }), [
    ["move", 5, 6],
    ["down", 3],
  ]);
  assert.deepEqual(
    [key("A", 8), key("c", 2), key("Tab", 8), key("Shift", 8), key("é")],
    [[["keys", "U0041"]], [["keys", "ctrl+U0063"]], [["keys", "shift+Tab"]], [], [["keys", "U00e9"]]],
  );
  assert.deepEqual(keyCombination("ctrl+s"), ["keys", "ctrl+U0073"]);
  assert.throws(() => keyCombination("--file"), /needs a key/);
});

test("the desktop is shared with the agent, and what I type is not kept", async (t) => {
  const logged = captureConsole(t);
  const requests: ScriptedRequest[] = [];
  const directory = createDataDirectory(t, {
    agents: { pc: { tools: ["shell"], computer: true, desktop: true } },
    secrets: { APP_PASSWORD: "demo" },
  });
  const { app, close } = await openTestApp(t, directory, (request, signal) => {
    requests.push(request);
    return script(request, signal);
  });
  const { instance } = app.containers;
  t.after(async () => {
    await close();
    removeComputer(instance, "pc");
  });
  const { call, server } = await openSignedInServer(t, app, "demo");
  const chat = chatOf(app, "pc");
  const desktop = app.desktops.of("pc");
  const shell = async (command: string) => (await runAs(app, "pc", command)).stdout.trim();
  const ask = async (text: string) => {
    const from = (await textsOf(app, chat.id)).length;
    await sendMessage(app, chat.id, text);
    return () =>
      until(
        "the agent answers",
        async () => (await textsOf(app, chat.id)).slice(from).find((each) => each.startsWith("saw: ")),
        30_000,
      );
  };

  assert.equal(await shell("pgrep Xvfb || echo off"), "off", "it starts only when it is used");
  assert.match(await (await ask("look"))(), /1280 by 800/);
  assert.equal(app.store.approvals.pending().length, 0, "looking does not ask");
  assert.equal(
    docker("inspect", "--format", "{{json .HostConfig.PortBindings}}", `ritma-${instance}-pc_computer`),
    "{}",
  );
  await shell(
    "setsid -f lxterminal -e 'bash -c \"cat > /workspace/typed.txt\"' > /dev/null 2>&1; for i in $(seq 50); do xdotool search --onlyvisible --class lxterminal && break; sleep 0.1; done; sleep 1",
  );

  assert.throws(() => desktop.enter([{ type: "text", text: "x" }]), /Take control/);
  assert.equal((await call("POST", "/api/desktop/pc/take")).status, 200);
  let frames = 0;
  const view = await desktop.watch({
    onFrame: (_frame, shown) => {
      frames++;
      shown();
    },
    onUrl: () => undefined,
    onClose: () => undefined,
  });
  await until("I see the desktop", () => frames > 0);
  const waiting = await ask("type");
  await approveNext(app, /^type "agent-text"$/);
  const typed = await call("POST", "/api/desktop/pc/input", {
    inputs: [
      { type: "text", text: SECRET },
      { type: "key", key: "Enter", code: "Enter", keyCode: 13 },
    ],
  });
  assert.equal(typed.status, 200);
  await until("my text arrives", async () => (await shell("cat /workspace/typed.txt")) === SECRET);
  assert.ok(!(await textsOf(app, chat.id)).some((text) => /user controlled/.test(text)), "the agent waits");
  assert.equal((await call("POST", "/api/desktop/pc/return")).status, 200);
  assert.match(await waiting(), /not performed/);
  assert.equal(await shell("cat /workspace/typed.txt"), SECRET, "the waiting action is not carried out later");

  await desktop.takeControl();
  await shell("pkill -f SECONDS_PER_FRAME");
  await until("control is back when the connection is lost", () => desktop.state().control === "agent");
  assert.match(await (await ask("look"))(), /user controlled/);

  const again = await ask("type");
  await approveNext(app, /agent-text/);
  await again();

  await t.test("it stops when unused, and the computer goes on", async () => {
    const quick = createDesktopSessions(app, 0);
    const session = quick.of("pc");
    const other = await session.watch({
      onFrame: (_frame, shown) => shown(),
      onUrl: () => undefined,
      onClose: () => undefined,
    });
    await quick.stopIdle();
    assert.notEqual(await shell("pgrep Xvfb || echo off"), "off", "it stays while I watch");
    other.close();
    view.close();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await quick.stopIdle();
    assert.equal(await shell("pgrep -a 'Xvfb|openbox|lxpanel|lxterminal' | grep -v defunct || echo off"), "off");
    assert.equal(
      app.containers.computers.info !== undefined && (await app.containers.computers.info("pc")).status,
      "running",
    );
    quick.close();
  });

  await t.test("it needs a login, a computer and enough memory", async () => {
    for (const [method, url] of [
      ["GET", "/api/desktop/pc/stream"],
      ["POST", "/api/desktop/pc/take"],
      ["POST", "/%61pi/desktop/pc/input"],
    ] as const) {
      assert.equal(
        (await server.inject({ method, url, headers: { host: "localhost", origin: "http://localhost" } })).statusCode,
        401,
        url,
      );
    }
    assert.notEqual((await call("PATCH", "/api/agents/pc/settings", { computer: false })).status, 200);
    await app.config.editGlobalFile(
      (text) => `${text === "{}\n" ? "" : text}\nlimits: { container: { memory: 512m } }\n`,
    );
    assert.match(app.desktops.state("pc")?.memoryProblem ?? "", /about 1 GB/);
    await assert.rejects(desktop.asAgent({ conversationId: 1, signal: AbortSignal.timeout(5_000) }, []), /about 1 GB/);
  });

  await close();
  const everything = [...readState(directory), JSON.stringify(requests), ...logged].join("\n");
  assert.match(everything, /agent-text/);
  for (const secret of ["Zebulon", "Quartz"]) assert.ok(!everything.includes(secret), secret);
});
