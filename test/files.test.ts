import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { test, type TestContext } from "node:test";
import type { App } from "../src/server/app.ts";
import type { FileEntry } from "../src/shared/files.ts";
import type { AgentSandbox, Containers } from "../src/server/containers/open.ts";
import { workspaceFiles } from "../src/server/files/files.ts";
import { PIXEL } from "./support/pixel.ts";
import { runAs } from "./support/shell.ts";
import { createDataDirectory, openTestApp } from "./support/app.ts";
import { openSignedInServer } from "./support/server.ts";

const STRANGE = ["a b.txt", 'it\'s "quoted".txt', "two\nlines.txt", "-rf", "$(id).txt", "été.txt", "\udcff.bin"];
const inQuery = (path: string) => encodeURIComponent(JSON.stringify(path));

async function openFilesApp(t: TestContext) {
  const directory = createDataDirectory(t, {
    agents: { alice: { tools: ["files"] }, bob: { tools: ["shell"] }, plain: {} },
    secrets: { APP_PASSWORD: "demo" },
  });
  const { app, close } = await openTestApp(t, directory, () => ({ text: "ok" }));
  t.after(async () => {
    const { instance } = app.containers;
    await close();
    execFileSync("docker", ["volume", "rm", "--force", `ritma-${instance}-alice`, `ritma-${instance}-bob`], {
      stdio: "ignore",
    });
  });
  const { server, call, cookie } = await openSignedInServer(t, app, "demo");
  const base = "/api/agents/alice/workspace";
  const list = async (path: string, limit = 100) => {
    const { status, body } = await call("GET", `${base}?path=${inQuery(path)}&limit=${limit}`);
    return { status, ...(JSON.parse(body) as { entries: FileEntry[]; total: number; error?: string }) };
  };
  const upload = async (
    folder: string,
    name: string,
    content: Uint8Array | string,
    extra: Record<string, string> = {},
  ) => {
    const response = await server.inject({
      method: "POST",
      url: `${base}/file?folder=${inQuery(folder)}&name=${inQuery(name)}`,
      payload: Buffer.from(content),
      headers: {
        host: "localhost",
        origin: "http://localhost",
        cookie,
        "content-type": "application/octet-stream",
        ...extra,
      },
    });
    return { status: response.statusCode, ...(JSON.parse(response.body) as { name?: string; error?: string }) };
  };
  const file = (path: string) => call("GET", `${base}/file?path=${inQuery(path)}`);
  const preview = async (path: string) => JSON.parse((await call("GET", `${base}/preview?path=${inQuery(path)}`)).body);
  const remove = (path: string) => call("DELETE", `${base}/file?path=${inQuery(path)}`);
  return { app, server, call, list, upload, file, preview, remove };
}

const shell = (app: App, command: string) => runAs(app, "alice", command);

async function readWith(program: string) {
  const open = async () => spawn(process.execPath, ["-e", program]);
  const { content } = await workspaceFiles({ open } as unknown as Containers, {} as AgentSandbox).open(
    "a",
    new AbortController().signal,
  );
  return Buffer.concat(await content.toArray()).toString();
}

test("a dishonest container cannot send more than the size it named", async () => {
  const header = 'process.stdout.write(JSON.stringify({ size: 4, imageType: null }) + "\\n")';
  assert.equal(
    await readWith(
      `${header}; process.stdout.write("ABCD"); setInterval(() => process.stdout.write("HTTP/1.1 200 OK"), 20)`,
    ),
    "ABCD",
  );
  assert.equal(await readWith(`${header}; process.stdout.write("ABCDHTTP/1.1 200 OK")`), "ABCD");
  await assert.rejects(readWith(`${header}; process.stdout.write("AB")`), /ended too early/);
  await assert.rejects(readWith('console.log("nonsense"); setInterval(() => {}, 1000)'), /could not be read/);
});

test("the Files tab", async (t) => {
  const { app, server, call, list, upload, file, preview, remove } = await openFilesApp(t);

  await t.test("needs the login session, the app's origin and an agent with a workspace", async () => {
    const url = `/api/agents/alice/workspace/file?path=${inQuery("a")}&folder=${inQuery("")}&name=${inQuery("a")}`;
    for (const path of [url, url.replace("/api", "/%61pi"), url.replace("/file", "/preview")])
      assert.equal((await server.inject({ url: path })).statusCode, 401, path);
    const headers = { host: "localhost", origin: "http://localhost", "content-type": "application/octet-stream" };
    assert.equal((await server.inject({ method: "POST", url, headers, payload: "x" })).statusCode, 401);
    assert.equal((await server.inject({ method: "DELETE", url, headers })).statusCode, 401);
    assert.equal((await upload("", "a", "x", { origin: "http://evil.example" })).status, 403);
    assert.match((await call("GET", `/api/agents/plain/workspace?path=${inQuery("")}&limit=1`)).body, /no workspace/);
  });

  await t.test("stays in the workspace, also through links and dots", async () => {
    await shell(
      app,
      "ln -s /etc outside; ln -s /etc/passwd password; ln -s ../chat/real.txt inner; echo real > real.txt; mkfifo pipe",
    );
    for (const path of ["..", "/etc", "chat/../../etc", "chat/outside", "/workspace/../etc"])
      assert.match((await list(path)).error ?? "", /outside the workspace/, path);
    for (const path of ["chat/password", "/etc/passwd", "../etc/passwd", "chat/outside/passwd"]) {
      assert.match((await file(path)).body, /outside the workspace/, path);
      assert.match((await preview(path)).error, /outside the workspace/, path);
    }
    assert.match((await upload("chat/outside", "x", "x")).error ?? "", /outside the workspace/);
    assert.match((await upload("chat", "../x", "x")).error ?? "", /cannot be used/);
    assert.match((await remove("chat/outside/passwd")).body, /outside the workspace/);
    for (const path of ["", "..", "chat/.."]) assert.equal((await remove(path)).status, 409, path);
    assert.match((await file("chat/pipe")).body, /not a file/);
    assert.equal((await file("chat/inner")).body, "real\n");
    const kinds = Object.fromEntries(
      (await list("chat")).entries.map(({ name, kind, isLink }) => [name, `${kind} ${isLink}`]),
    );
    assert.deepEqual(kinds, {
      inner: "file true",
      outside: "other true",
      password: "other true",
      pipe: "other false",
      "real.txt": "file false",
    });
    assert.equal((await remove("chat/outside")).status, 200);
    assert.match((await shell(app, "ls /etc/passwd")).stdout, /passwd/);
    assert.equal((await call("GET", "/api/agents/alice/workspace?path=chat&limit=1")).status, 400);
  });

  await t.test("handles strange names, and never overwrites a file", async () => {
    for (const name of STRANGE) assert.equal((await upload("names", name, `in ${STRANGE.indexOf(name)}`)).name, name);
    const { entries, total } = await list("names");
    assert.equal(total, STRANGE.length);
    assert.deepEqual(entries.map(({ name }) => name).sort(), [...STRANGE].sort());
    for (const name of STRANGE) {
      const got = await file(`names/${name}`);
      assert.equal(got.body, `in ${STRANGE.indexOf(name)}`);
      assert.match(String(got.headers["content-disposition"]), /^attachment; filename\*=UTF-8''[\w%.~!-]+$/);
    }
    assert.equal((await upload("names", "a b.txt", "second")).name, "a b-1.txt");
    assert.equal((await file("names/a b.txt")).body, "in 0");
    for (const name of STRANGE) assert.equal((await remove(`names/${name}`)).status, 200, name);
    assert.deepEqual(
      (await list("names")).entries.map(({ name }) => name),
      ["a b-1.txt"],
    );
    assert.equal((await remove("names")).status, 200);
    assert.deepEqual(await list("names"), { status: 200, entries: [], total: 0 });
  });

  await t.test("files made by an agent never run in the app", async () => {
    const page = "<script>fetch('/api/approvals/1')</script>";
    for (const name of ["page.html", "drawing.svg", "fake.png"]) {
      await upload(
        "chat",
        name,
        name === "drawing.svg" ? `<svg xmlns="http://www.w3.org/2000/svg">${page}</svg>` : page,
      );
      const { headers } = await file(`chat/${name}`);
      assert.equal(headers["content-type"], "application/octet-stream", name);
      assert.equal(headers["x-content-type-options"], "nosniff");
      assert.match(String(headers["content-disposition"]), /^attachment/);
      assert.equal(headers["content-security-policy"], "default-src 'none'; sandbox");
      assert.match((await preview(`chat/${name}`)).text, /<script>/);
    }
    await upload("chat", "dot.png", Buffer.from(PIXEL, "base64"));
    assert.equal((await preview("chat/dot.png")).imageType, "image/png");
    const image = await file("chat/dot.png");
    assert.deepEqual(
      [image.headers["content-type"], image.headers["content-security-policy"]],
      ["image/png", "default-src 'none'; sandbox"],
    );
    assert.match(String(image.headers["content-disposition"]), /^attachment/);
  });

  await t.test("large and binary files, and thousands of entries", async () => {
    const binary = Uint8Array.from({ length: 30 * 1024 * 1024 }, (_, index) => (index * 31) % 256);
    assert.equal((await upload("chat", "data.bin", binary)).status, 200);
    const got = await file("chat/data.bin");
    assert.equal(createHash("sha256").update(got.raw).digest("hex"), createHash("sha256").update(binary).digest("hex"));
    assert.equal((await preview("chat/data.bin")).text, null);
    await shell(app, "yes é | head -c 5000000 > long.txt; mkdir many; cd many; seq 12000 | xargs touch");
    const long = await preview("chat/long.txt");
    assert.deepEqual([long.isWhole, long.size, long.text.length > 100_000], [false, 5_000_000, true]);
    const many = await list("chat/many", 500);
    assert.deepEqual([many.entries.length, many.total], [500, 12_000]);
  });

  await t.test("an interrupted upload leaves nothing", async () => {
    assert.match(
      (await upload("partial", "half.txt", "half", { "content-length": "4000" })).error ?? "",
      /interrupted|usable/,
    );
    assert.equal((await list("partial")).total, 0);
  });
});
