import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test, type TestContext } from "node:test";
import { networkInterfaces } from "node:os";
import type { App } from "../src/server/app.ts";
import type { AddressInfo } from "node:net";
import type { ComputerInfo } from "../src/shared/computer.ts";
import { deleteAgent } from "../src/server/deleteAgent.ts";
import { decide } from "../src/server/permissions/decide.ts";
import type { Script } from "../src/server/runtime/scripted.ts";
import { sendMessage } from "../src/server/threads/control.ts";
import { runAs } from "./support/shell.ts";
import { chatOf, createDataDirectory, lastMessage, openTestApp, until } from "./support/app.ts";
import { docker, quietly, removeComputer } from "./support/docker.ts";
import { openSignedInServer } from "./support/server.ts";

const KEY = "sk-provider-key-must-stay-out";
const script: Script = (request) =>
  lastMessage(request).text === "ask for a computer"
    ? {
        calls: [
          {
            name: "propose_settings_change",
            arguments: { file: "agent.yaml", old_text: "", new_text: "computer: true\n" },
          },
        ],
      }
    : { text: "ok" };

async function openComputerApp(t: TestContext, agents = ["pc"]) {
  const settings = Object.fromEntries(agents.map((id) => [id, { tools: ["shell", "files"], computer: true }]));
  const directory = createDataDirectory(t, {
    agents: { ...settings, locked: { tools: ["shell"], permissions: { "*": "allow" } } },
    config: {
      providers: { anthropic: { api_key_env: "ANTHROPIC_API_KEY" } },
      limits: { container: { memory: "512m", cpus: 1, processes: 128 } },
    },
    secrets: { APP_PASSWORD: "demo", ANTHROPIC_API_KEY: KEY },
  });
  const opened = await openTestApp(t, directory, script);
  const { instance } = opened.app.containers;
  t.after(async () => {
    await opened.close();
    for (const id of agents) removeComputer(instance, id);
    quietly(() => docker("volume", "rm", "--force", `ritma-${instance}-locked`));
  });
  return { directory, instance, ...opened };
}

async function shell(
  app: App,
  command: string,
  options: { agentId?: string; signal?: AbortSignal; timeoutSeconds?: number } = {},
) {
  const { agentId = "pc", ...limits } = options;
  const { stdout, stderr } = await runAs(app, agentId, command, { timeoutSeconds: 40, ...limits });
  return `${stdout}${stderr}`.trim();
}

const INSTALL =
  "sudo sh -c 'printf \"#!/bin/sh\\necho tool works\\n\" > /usr/local/bin/tool; chmod +x /usr/local/bin/tool'";

test("a computer is an own machine without a way to the private network or the host", async (t) => {
  const { app, directory, instance } = await openComputerApp(t);
  const http = createServer((_request, response) => response.end("reached"));
  await new Promise<void>((resolve) => http.listen(0, "0.0.0.0", resolve));
  t.after(() => http.close());
  const { port } = http.address() as AddressInfo;
  await shell(app, "true");
  const guard = `ritma-${instance}-pc_guard`;
  const neighbour = docker(
    "run",
    "--detach",
    "--rm",
    "--network",
    guard,
    "ritma-agent",
    "node",
    "-e",
    "require('http').createServer((q, r) => r.end('reached')).listen(80)",
  );
  t.after(() => quietly(() => docker("rm", "--force", neighbour)));
  const neighbourAddress = docker(
    "inspect",
    "--format",
    "{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}",
    neighbour,
  );
  const gateway = docker("inspect", "--format", "{{range .NetworkSettings.Networks}}{{.Gateway}}{{end}}", neighbour);
  const hostAddresses = Object.values(networkInterfaces())
    .flat()
    .flatMap((each) => (each?.family === "IPv4" && !each.internal ? [each.address] : []));
  const targets = [
    `${neighbourAddress}:80`,
    ...[gateway, "172.17.0.1", "0.250.250.254", "169.254.169.254", ...hostAddresses].map(
      (address) => `${address}:${port}`,
    ),
  ];
  const probe = targets.map((target) => `curl -s -m 4 http://${target} || echo blocked`).join("; ");
  const blocked = targets.map(() => "blocked").join("\n");

  await t.test("sudo works, and installed programs are found", async () => {
    assert.equal(await shell(app, "id -u; sudo id -u"), "1000\n0");
    assert.equal(await shell(app, `${INSTALL}; tool; stat -c %U . /usr/local/bin/tool`), "tool works\nnode\nroot");
  });

  await t.test("the internet and names work, the private network and the host do not", async () => {
    assert.equal(docker("exec", neighbour, "curl", "-s", "-m", "4", "http://127.0.0.1"), "reached");
    assert.match(
      await shell(
        app,
        "curl -s -m 15 -o /dev/null -w '%{http_code}' https://example.com; getent ahostsv4 example.com | head -1",
      ),
      /^200\d/,
    );
    assert.equal(await shell(app, probe), blocked);
    assert.match(
      await shell(
        app,
        "ip -6 route show default; curl -s -g -m 4 'http://[fe80::1%eth0]/' 'http://[2606:4700:4700::1111]/' || echo blocked",
      ),
      /blocked$/,
    );
  });

  await t.test("sudo cannot remove the block, not even by replacing what starts first", async () => {
    const attempts = [
      "nft flush ruleset",
      "nft delete table inet guard",
      "ip link add dummy0 type dummy",
      "ip route add 10.0.0.0/8 dev lo",
      "unshare --net true",
      "mount -t tmpfs none /mnt",
      "sysctl -w net.ipv4.ip_forward=1",
      "python3 -c 'import socket; socket.socket(socket.AF_PACKET, socket.SOCK_RAW)'",
      "python3 -c 'import socket; socket.socket(socket.AF_INET, socket.SOCK_RAW, 255)'",
    ];
    for (const attempt of attempts)
      assert.equal(
        await shell(app, `sudo ${attempt} > /dev/null 2>&1 && echo done || echo refused`),
        "refused",
        attempt,
      );
    await shell(
      app,
      `printf '#!/bin/bash\\n{ ${probe}; } > /workspace/early.txt\\nexec -a sleep tail -f /dev/null\\n' > sleep.sh; sudo cp /usr/bin/sleep /usr/bin/sleep.real; chmod +x sleep.sh; sudo cp --remove-destination sleep.sh /usr/bin/sleep`,
    );
    await app.containers.computers.restart("pc");
    await until(
      "the replaced program ran",
      async () => (await shell(app, "cat /workspace/early.txt")).split("\n").length === targets.length,
      40_000,
    );
    assert.equal(await shell(app, "cat /workspace/early.txt"), blocked);
    assert.equal(await shell(app, probe), blocked);
    await shell(app, "sudo mv /usr/bin/sleep.real /usr/bin/sleep");
  });

  await t.test("it does not start without the block", async () => {
    docker("stop", "--time", "1", `ritma-${instance}-pc_computer`, guard);
    assert.throws(() => docker("start", `ritma-${instance}-pc_computer`), /non running container/);
    assert.equal(await shell(app, probe), blocked);
    docker("stop", "--time", "1", `ritma-${instance}-pc_computer`, guard);
    docker("start", guard);
    docker("start", `ritma-${instance}-pc_computer`);
    assert.equal(
      docker("exec", `ritma-${instance}-pc_computer`, "sh", "-c", "curl -s -m 3 http://1.1.1.1 || echo closed"),
      "closed",
      "started by hand, it has no network at all",
    );
    await app.containers.computers.restart("pc");
    assert.equal(await shell(app, probe), blocked);
  });

  await t.test("a command cancelled while the computer starts does not run", async () => {
    await app.containers.computers.restart("pc");
    docker("stop", "--time", "1", `ritma-${instance}-pc_computer`);
    await assert.rejects(shell(app, "touch /workspace/cancelled", { signal: AbortSignal.timeout(20) }));
    assert.equal(await shell(app, "ls /workspace/cancelled 2> /dev/null || echo none"), "none");
  });

  await t.test("it has no privileges, socket, host mount or secret", async () => {
    const { HostConfig: host, Mounts: mounts } = JSON.parse(docker("inspect", `ritma-${instance}-pc_computer`))[0];
    assert.deepEqual(
      [host.Privileged, host.CapDrop, host.Binds, host.PidMode, host.IpcMode],
      [false, ["ALL"], [`ritma-${instance}-pc:/workspace`], "", "private"],
    );
    assert.ok(!JSON.stringify(host.CapAdd).match(/NET|SYS|RAW|MKNOD/));
    assert.deepEqual(
      mounts.map(({ Type }: { Type: string }) => Type),
      ["volume"],
    );
    const seen = await shell(
      app,
      "sudo env; sudo cat /proc/*/environ /proc/*/cmdline 2>/dev/null | tr '\\0' '\\n'; mount; sudo ls -la /run /var/run/",
    );
    for (const hidden of [KEY, directory, "docker.sock"]) assert.ok(!seen.includes(hidden), hidden);
    assert.equal(await shell(app, "cat /sys/fs/cgroup/memory.max /sys/fs/cgroup/pids.max"), `${512 * 1024 ** 2}\n128`);
  });

  await t.test("time limits and stopping also end what sudo started", async () => {
    await shell(app, "sudo sleep 301 & sudo sleep 302", { timeoutSeconds: 1 });
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 700);
    await shell(app, "sudo sleep 303 & sudo sleep 304", { signal: controller.signal });
    await until(
      "nothing is left",
      async () => (await shell(app, "pgrep -af '^(sudo )?sleep 30' || echo none")) === "none",
      10_000,
    );
  });

  await t.test("other agents stay locked", async () => {
    assert.equal(
      await shell(
        app,
        "id -u; touch /etc/x 2>&1; which sudo || echo no sudo; ls /sys/class/net; grep NoNewPrivs /proc/self/status",
        { agentId: "locked" },
      ),
      "1000\ntouch: cannot touch '/etc/x': Read-only file system\nno sudo\nlo\nNoNewPrivs:\t1",
    );
    assert.match(
      docker(
        "inspect",
        "--format",
        "{{.HostConfig.SecurityOpt}} {{.HostConfig.CapAdd}} {{.HostConfig.ReadonlyRootfs}}",
        `ritma-${instance}-locked`,
      ),
      /no-new-privileges\] \[\] true/,
    );
  });
});

test("a computer survives restarts and changed limits, and is only lost when I say so", async (t) => {
  const { app, close, directory, instance } = await openComputerApp(t);
  const name = `ritma-${instance}-pc_computer`;
  await shell(app, `${INSTALL}; echo mine > /workspace/chat/mine.txt`);
  const id = docker("inspect", "--format", "{{.Id}}", name);
  await app.config.editGlobalFile((text) => text.replace("512m", "300m"));
  await until(
    "the limit is applied",
    () => docker("inspect", "--format", "{{.HostConfig.Memory}}", name) === String(300 * 1024 ** 2),
  );
  await close();
  assert.equal(docker("inspect", "--format", "{{.Id}} {{.State.Running}}", name), `${id} false`);

  const { app: again } = await openTestApp(t, directory, script);
  assert.equal(await shell(again, "tool; cat mine.txt"), "tool works\nmine");
  assert.equal(docker("inspect", "--format", "{{.Id}}", name), id);
  const { call } = await openSignedInServer(t, again, "demo");
  const act = async (method: "GET" | "POST" | "DELETE", path = "") => {
    const { status, body } = await call(method, `/api/agents/pc/computer${path}`);
    assert.equal(status, 200, body);
    return JSON.parse(body) as ComputerInfo;
  };

  await t.test("a snapshot brings programs back", async () => {
    const { snapshots, status, workspaceBytes } = await act("POST", "/snapshots");
    assert.deepEqual([snapshots.length, status, (workspaceBytes ?? 0) > 0], [1, "running", true]);
    await act("POST", "/reset");
    assert.match(await shell(again, "tool; cat mine.txt"), /^mine\n.*tool: command not found$/);
    await act("POST", `/snapshots/${snapshots[0]!.id}/restore`);
    assert.equal(await shell(again, "tool; cat mine.txt"), "tool works\nmine");
    assert.equal((await call("DELETE", `/api/agents/pc/computer/snapshots/${snapshots[0]!.id}`)).status, 409);
    assert.equal((await call("POST", "/api/agents/pc/computer/snapshots/123/restore")).status, 409);
  });

  await t.test("a lost guard does not lose the computer", async () => {
    docker("rm", "--force", `ritma-${instance}-pc_guard`);
    const works = async () =>
      assert.equal(await shell(again, "tool; curl -s -m 4 http://192.168.1.1 || echo blocked"), "tool works\nblocked");
    await works();
    docker("stop", "--time", "1", name, `ritma-${instance}-pc_guard`);
    docker("network", "disconnect", "--force", `ritma-${instance}-pc_guard`, `ritma-${instance}-pc_guard`);
    docker("network", "rm", `ritma-${instance}-pc_guard`);
    await works();
    docker("stop", "--time", "1", name);
    docker("rename", name, `${name}_next`);
    await works();
    assert.equal(
      docker(
        "image",
        "ls",
        "--quiet",
        "--filter",
        "dangling=true",
        "--filter",
        `label=app.computer.owner=${instance}-pc`,
      ).split("\n").length,
      1,
      "only the image in use is kept",
    );
  });

  await t.test("switching it off keeps it, and files carry over", async () => {
    await call("PATCH", "/api/agents/pc/settings", { computer: false });
    await until("it stops", () => docker("inspect", "--format", "{{.State.Running}}", name) === "false");
    assert.equal(await shell(again, "which tool sudo || echo none; cat mine.txt; ls /sys/class/net"), "none\nmine\nlo");
    assert.equal((await call("POST", "/api/agents/pc/computer/restart")).status, 409);
    await call("PATCH", "/api/agents/pc/settings", { computer: true });
    assert.equal(await shell(again, "tool; cat mine.txt"), "tool works\nmine");
  });

  await t.test("deleting removes all but the workspace", async () => {
    assert.deepEqual((await act("DELETE")).snapshots, []);
    assert.equal(docker("ps", "--all", "--quiet", "--filter", `label=app.computer=${instance}`), "");
    assert.match(await shell(again, "tool; cat mine.txt"), /^mine/);
  });
});

test("a snapshot succeeds while other computers are set up", async (t) => {
  const { app } = await openComputerApp(t, ["pc", "other"]);
  await Promise.all([shell(app, INSTALL), shell(app, "true", { agentId: "other" })]);
  const { computers } = app.containers;
  const resetOften = async () => {
    for (let round = 0; round < 3; round++) await computers.reset("other");
  };
  const snapshotOften = async () => {
    for (let round = 0; round < 3; round++) await computers.snapshot("pc");
  };
  await Promise.all([resetOften(), snapshotOften()]);
  assert.equal((await computers.info("pc")).snapshots.length, 3);
});

test("a computer needs my decision", async (t) => {
  const { app } = await openComputerApp(t, []);
  const { call, server } = await openSignedInServer(t, app, "demo");
  const chat = chatOf(app, "locked");
  assert.equal(app.config.agents.get("locked")?.computer, false);
  await sendMessage(app, chat.id, "ask for a computer");
  const approval = await until("it asks, although a rule allows everything", () => app.store.approvals.pending()[0]);
  assert.match(approval.detail, /computer: true/);
  assert.equal(app.config.agents.get("locked")?.computer, false);
  assert.equal(decide({ permissions: {} }, { name: "shell", effect: "outside" }), "ask");
  await call("PATCH", "/api/agents/locked/settings", { computer: true, permissions: {} });
  assert.equal(app.runtime.toolIn("agent:locked:chat", "shell")?.effect, "outside");
  assert.match(app.runtime.toolIn("agent:locked:chat", "shell")?.description ?? "", /own computer[^]*apt-get install/);
  assert.equal((await server.inject({ url: "/api/agents/locked/computer" })).statusCode, 401);
  assert.equal(
    (
      await server.inject({
        method: "POST",
        url: "/%61pi/agents/locked/computer/reset",
        headers: { host: "localhost", origin: "http://localhost" },
      })
    ).statusCode,
    401,
  );
  await call("PATCH", "/api/agents/locked/settings", { computer: false });
});

test("deleting an agent deletes its computer, snapshots and files", async (t) => {
  const { app, instance } = await openComputerApp(t);
  await shell(app, "echo kept > /workspace/note.txt");
  await app.containers.computers.snapshot("pc");
  assert.equal((await app.containers.computers.info("pc")).snapshots.length, 1);

  await deleteAgent(app, "pc");

  assert.deepEqual(app.errors(), []);
  const name = `ritma-${instance}-pc`;
  assert.equal(docker("ps", "--all", "--quiet", "--filter", `name=${name}`), "");
  assert.equal(docker("volume", "ls", "--quiet", "--filter", `name=${name}`), "");
  assert.equal(docker("network", "ls", "--quiet", "--filter", `name=${name}`), "");
  assert.equal(docker("image", "ls", "--quiet", "--filter", `reference=ritma-snapshot:${instance}-pc.*`), "");
});
