import assert from "node:assert/strict";
import { test } from "node:test";
import { createServer } from "../src/server/http/server.ts";
import { sendMessage } from "../src/server/threads/control.ts";
import { SERVER_PROBLEM } from "../src/shared/configFiles.ts";
import { collectProblems } from "../src/server/problems.ts";
import { chatOf, createDataDirectory, openTestApp, until } from "./support/app.ts";
import { openSignedInServer } from "./support/server.ts";

test("only a signed-in browser on the app's own origin can act", async (t) => {
  const directory = createDataDirectory(t, { agents: { coder: {} }, secrets: { APP_PASSWORD: "correct horse" } });
  const { app } = await openTestApp(t, directory, () => ({ text: "hi" }));
  const server = await createServer(app);
  t.after(() => server.close());
  const headers = { host: "localhost:4310", origin: "http://localhost:4310" };
  const post = (url: string, payload: object, extra = {}) =>
    server.inject({ method: "POST", url, payload, headers: { ...headers, ...extra } });
  const chatUrl = `/api/threads/${chatOf(app, "coder").id}/messages`;

  assert.equal((await server.inject({ url: chatUrl })).statusCode, 401);
  assert.equal((await server.inject({ url: "/api/events" })).statusCode, 401);
  assert.equal((await post(chatUrl, { text: "hi" })).statusCode, 401);
  for (const url of ["/%61pi/agents/coder/files", "/ap%69/connections", "http://localhost/api/connections"])
    assert.equal((await server.inject({ url })).statusCode, 401, url);
  assert.equal(
    (await post("/%61pi/agents/coder/memory", { text: "planted" }, { origin: "http://evil.example" })).statusCode,
    403,
  );
  assert.equal((await post("/api/login", { password: "wrong" })).statusCode, 401);

  const login = await post("/api/login", { password: "correct horse" });
  const cookie = String(login.headers["set-cookie"]).split(";")[0]!;
  assert.match(String(login.headers["set-cookie"]), /HttpOnly; SameSite=Strict/);
  assert.equal((await post(chatUrl, { text: "hi" }, { cookie })).statusCode, 200);
  assert.equal((await post(chatUrl, { text: "hi" }, { cookie, origin: "http://evil.example" })).statusCode, 403);
  const [, signature] = cookie.split(".");
  const forged = `ritma_session=${Date.now() + 9e9}.${signature}`;
  assert.equal((await post(chatUrl, { text: "hi" }, { cookie: forged })).statusCode, 401);

  for (let attempt = 0; attempt < 5; attempt++) await post("/api/login", { password: "wrong" });
  assert.equal((await post("/api/login", { password: "correct horse" })).statusCode, 429);
});

test("the password can come from the environment, and the one in secrets.env wins", async (t) => {
  process.env.APP_PASSWORD = "from environment";
  t.after(() => delete process.env.APP_PASSWORD);
  const directory = createDataDirectory(t, { agents: { coder: {} }, secrets: {} });
  const { app } = await openTestApp(t, directory, () => ({ text: "hi" }));
  const server = await createServer(app);
  t.after(() => server.close());
  const headers = { host: "localhost", origin: "http://localhost" };
  const login = async (password: string) =>
    (await server.inject({ method: "POST", url: "/api/login", headers, payload: { password } })).statusCode;

  assert.equal(await login("from environment"), 200);
  app.secrets.set("APP_PASSWORD", "from file");
  assert.equal(await login("from environment"), 401);
  assert.equal(await login("from file"), 200);
});

test("a request that cannot be read is refused, not reported as a server problem", async (t) => {
  const directory = createDataDirectory(t, { agents: { coder: {} }, secrets: { APP_PASSWORD: "demo" } });
  const { app } = await openTestApp(t, directory, () => ({ text: "hi" }));
  const server = await createServer(app);
  t.after(() => server.close());
  const headers = { host: "localhost", origin: "http://localhost", "content-type": "application/json" };
  const login = (payload: string) => server.inject({ method: "POST", url: "/api/login", headers, payload });
  assert.equal((await login("{ not json")).statusCode, 400);
  assert.equal((await login(JSON.stringify({ password: "x".repeat(2 * 1024 * 1024) }))).statusCode, 413);
  assert.deepEqual(
    collectProblems(app).filter(({ path }) => path === SERVER_PROBLEM),
    [],
  );
});

test("one event stream follows the threads it names, and no others", async (t) => {
  const password = "correct horse";
  const directory = createDataDirectory(t, {
    agents: { coder: {}, writer: {}, reader: {} },
    secrets: { APP_PASSWORD: password },
  });
  const { app } = await openTestApp(t, directory, () => ({ text: "hi" }));
  const { server, cookie } = await openSignedInServer(t, app, password);
  const address = await server.listen({ port: 0, host: "127.0.0.1" });
  const [coder, writer, reader] = ["coder", "writer", "reader"].map((id) => chatOf(app, id).id) as [
    string,
    string,
    string,
  ];
  for (const id of [coder, writer, reader]) await sendMessage(app, id, "hello");

  const follow = async (threads: string[]) => {
    const closing = new AbortController();
    const search = new URLSearchParams(threads.map((id) => ["thread", id]));
    const response = await fetch(`${address}/api/events?${search}`, { headers: { cookie }, signal: closing.signal });
    let received = "";
    const reading = (async () => {
      for await (const chunk of response.body!.pipeThrough(new TextDecoderStream())) received += chunk;
    })().catch(() => undefined);
    const followed = () =>
      new Set([...received.matchAll(/^event: thread\ndata: (.*)\n\n/gm)].map(([, data]) => JSON.parse(data!).threadId));
    await until("every named thread is sent", () => threads.every((id) => followed().has(id)));
    closing.abort();
    await reading;
    return [...followed()].sort();
  };

  assert.deepEqual(await follow([coder]), [coder]);
  assert.deepEqual(await follow([coder, writer]), [coder, writer].sort());
});
