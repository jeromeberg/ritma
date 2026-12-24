import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import type { App } from "../src/server/app.ts";
import type { ScriptedRequest } from "../src/server/runtime/scripted.ts";
import { sendMessage } from "../src/server/threads/control.ts";
import { createTerminalSessions } from "../src/server/terminal/sessions.ts";
import { runAs } from "./support/shell.ts";
import { captureConsole, readState } from "./support/traces.ts";
import { chatOf, createDataDirectory, openTestApp, textsOf, until } from "./support/app.ts";
import { docker, removeComputer } from "./support/docker.ts";
import { openSignedInServer } from "./support/server.ts";

const SECRET = "Zebulon-typed-this";
const CONTROL_SEQUENCES = /\x1b(\[[?\d;]*[a-zA-Z]|\][^\x07]*\x07)/g;

async function openTerminalApp(t: TestContext, agent: Record<string, unknown> = {}) {
  const requests: ScriptedRequest[] = [];
  const directory = createDataDirectory(t, {
    agents: { dev: { tools: ["shell"], ...agent }, plain: { tools: [] } },
    secrets: { APP_PASSWORD: "demo" },
  });
  const opened = await openTestApp(t, directory, (request) => {
    requests.push(request);
    return { text: "ok" };
  });
  const { instance } = opened.app.containers;
  t.after(async () => {
    await opened.close();
    removeComputer(instance, "dev");
  });
  return { ...opened, directory, requests, instance, ...(await openSignedInServer(t, opened.app, "demo")) };
}

function read(app: App) {
  let output = "";
  let ended = false;
  const leave = app.terminals.of("dev").watch({
    onOutput: (bytes, _isReplay, delivered) => {
      output += bytes.toString();
      delivered();
    },
    onEnd: () => void (ended = true),
  });
  return {
    leave,
    ended: () => ended,
    seen: (expected: RegExp) =>
      until(`${expected} is shown`, () => expected.exec(output.replace(CONTROL_SEQUENCES, "")), 8_000),
  };
}

const processes = async (app: App, pattern: string) =>
  (await runAs(app, "dev", `ps -eo user=,args= | grep -E '${pattern}' | grep -v grep || echo none`)).stdout.trim();

const folder = "threads/00000000-0000-4000-8000-000000000001";

test("the terminal is a real one, in the agent's own container", async (t) => {
  const logged = captureConsole(t);
  const { app, call, server, directory, requests, instance, close } = await openTerminalApp(t);
  const name = `ritma-${instance}-dev`;
  const terminal = "/api/agents/dev/terminal";
  const type = async (data: string) => assert.equal((await call("POST", `${terminal}/input`, { data })).status, 200);

  assert.equal((await call("GET", `${terminal}/stream`)).status, 409);
  assert.equal(docker("ps", "--all", "--quiet", "--filter", `name=${name}`), "", "nothing starts before I open it");
  assert.equal((await call("POST", terminal, { folder: "../etc" })).status, 400);
  assert.equal((await call("POST", "/api/agents/plain/terminal", { folder: "chat" })).status, 409);
  assert.equal((await call("POST", terminal, { folder })).status, 200);
  assert.deepEqual(app.terminals.state("dev"), { running: true });
  assert.equal(app.terminals.state("plain"), null);
  const screen = read(app);

  await t.test("size, folder, Ctrl-C and completion", async () => {
    assert.equal((await call("POST", `${terminal}/size`, { columns: 101, rows: 33 })).status, 200);
    await type("stty size; pwd; tty\r");
    await screen.seen(new RegExp(`33 101\\s+/workspace/${folder}\\s+/dev/pts/`));
    await type("sleep 400\r");
    await until("it runs", async () => (await processes(app, "sleep 400")) !== "none");
    await type("\x03echo after-$((40+2))\r");
    await screen.seen(/after-42/);
    await type("cat /etc/debian_v\t\r");
    await screen.seen(/debian_version[^]*\d+\.\d+/);
  });

  await t.test("it has the limits of the agent", async () => {
    await type(
      "clear; id -u; ls /sys/class/net; touch /etc/x; grep NoNew /proc/self/status; ls -d /var/run/docker.sock\r",
    );
    await screen.seen(/1000\s+lo\s[^]*Read-only file system[^]*NoNewPrivs:\s+1[^]*No such file/);
  });

  await t.test("it stays open while nobody looks, and shows what happened", async () => {
    screen.leave();
    await type(`echo ${SECRET} | tr a-z A-Z; sleep 1; echo later-$((1+1))\r`);
    await new Promise((resolve) => setTimeout(resolve, 1_300));
    const again = read(app);
    await again.seen(/ZEBULON-TYPED-THIS\s+later-2/);
    again.leave();
  });

  await t.test("a slow viewer holds the output back instead of filling memory", async () => {
    let shown = 0;
    const leave = app.terminals
      .of("dev")
      .watch({ onOutput: (bytes) => void (shown += bytes.length), onEnd: () => undefined });
    await type("head -c 20000000 /dev/zero | tr '\\0' x\r");
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    assert.ok(shown < 3_000_000, String(shown));
    leave();
    await type("clear; echo done-$((3+4))\r");
    const after = read(app);
    await after.seen(/done-7/);
    after.leave();
  });

  await t.test("no process stays behind, however it ends", async () => {
    const start = "(setsid sleep 401 &) ; nohup sleep 402 > /dev/null 2>&1 & disown; sleep 0.3; echo ready-$((1+4))\r";
    for (const finish of [() => call("DELETE", terminal), () => type("exit\r")]) {
      await call("POST", terminal, { folder: "chat" });
      const watching = read(app);
      await type(start);
      await watching.seen(/ready-5/);
      assert.match(await processes(app, "sleep 40[12]"), /401[^]*402|402[^]*401/);
      await finish();
      await until("it has ended", () => watching.ended() && !app.terminals.of("dev").isRunning());
      assert.equal(await processes(app, "sleep 40|bash"), "none");
    }
  });

  await t.test("it ends with the container, without use and without the shell tool", async () => {
    await call("POST", terminal, { folder: "chat" });
    docker("rm", "--force", name);
    await until("it has ended", () => !app.terminals.of("dev").isRunning());

    const quick = createTerminalSessions(app, 0);
    await quick.of("dev").open("/workspace/chat");
    await new Promise((resolve) => setTimeout(resolve, 20));
    await quick.endUnwanted();
    assert.deepEqual(quick.state("dev"), { running: false });
    quick.close();

    await call("POST", terminal, { folder: "chat" });
    const session = app.terminals.of("dev");
    await call("PATCH", "/api/agents/dev/settings", { tools: ["files"] });
    await until("it has ended", () => !session.isRunning());
    await call("PATCH", "/api/agents/dev/settings", { tools: ["shell"] });
  });

  await t.test("it needs a login and the same origin", async () => {
    const from = { host: "localhost", origin: "http://localhost" };
    for (const [method, url] of [
      ["GET", `${terminal}/stream`],
      ["POST", terminal],
      ["DELETE", terminal],
      ["POST", `${terminal}/input`],
      ["POST", "/%61pi/agents/dev/terminal/size"],
    ] as const) {
      assert.equal((await server.inject({ method, url, headers: from })).statusCode, 401, url);
    }
    assert.equal(
      (
        await server.inject({
          method: "POST",
          url: `${terminal}/input`,
          headers: { host: "localhost", origin: "http://evil.example" },
          payload: { data: "x" },
        })
      ).statusCode,
      403,
    );
  });

  await sendMessage(app, chatOf(app, "dev").id, "hello");
  await until("the agent answers", async () => (await textsOf(app, chatOf(app, "dev").id)).includes("ok"));
  await close();
  const everything = [...readState(directory), JSON.stringify(requests), ...logged].join("\n");
  assert.match(everything, /hello/);
  for (const text of [SECRET, "ZEBULON", "after-42"]) assert.ok(!everything.includes(text), text);
});

test("on a computer the terminal has sudo, stays blocked and leaves nothing behind", async (t) => {
  const { app, call } = await openTerminalApp(t, { computer: true });
  const terminal = "/api/agents/dev/terminal";
  await call("POST", terminal, { folder: "chat" });
  const screen = read(app);
  const type = (data: string) => call("POST", `${terminal}/input`, { data });
  await type("sudo id -u; curl -s -m 4 http://192.168.1.1 || echo blocked-$((1+1)); sudo nft flush ruleset\r");
  await screen.seen(/[\r\n]0\s[^]*blocked-2[^]*not permitted/);
  await type(
    "sudo setsid -f sleep 403; sudo -u nobody setsid -f sleep 404; setsid -f sleep 405; sudo env -i setsid -f sleep 406; echo ready-$((1+4))\r",
  );
  await screen.seen(/ready-5/);
  assert.match(await processes(app, "sleep 40[3456]$"), /root[^]*nobody|nobody[^]*root/);
  await call("DELETE", terminal);
  assert.equal(await processes(app, "sleep 40[3456]$"), "none");
});
