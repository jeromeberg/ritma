import assert from "node:assert/strict";
import { test } from "node:test";
import { collectProblems } from "../src/server/problems.ts";
import type { SecretState } from "../src/shared/types.ts";
import { createDataDirectory, openTestApp, until } from "./support/app.ts";
import { startMcpServer } from "./support/mcpServer.ts";
import { openSignedInServer } from "./support/server.ts";

test("a missing key is named, can be set, and connects the server; no value comes back", async (t) => {
  const mail = await startMcpServer(t, async (text) => text);
  const remote = (variable: string) => ({
    server: { type: "http", url: mail.url, headers: { Authorization: variable } },
  });
  const directory = createDataDirectory(t, {
    agents: { coder: { connectors: ["mail"] } },
    connectors: { mail: remote("CONNECTOR_MAIL__TOKEN"), unused: remote("CONNECTOR_UNUSED__TOKEN") },
    secrets: { APP_PASSWORD: "demo", OTHER: "other" },
  });
  const { app } = await openTestApp(t, directory, () => ({}));
  const { call } = await openSignedInServer(t, app, "demo");
  const status = () => app.servers.statuses("coder")[0];

  await until("it fails", () => status()?.status === "failed");
  assert.match(status()!.detail, /CONNECTOR_MAIL__TOKEN is missing/);
  assert.deepEqual(
    collectProblems(app).filter(({ secret }) => secret),
    [{ path: "secrets.env", message: "CONNECTOR_MAIL__TOKEN is not set.", secret: "CONNECTOR_MAIL__TOKEN" }],
  );

  for (const value of ["", "a\nAPP_PASSWORD=x", "a'b", "a\\b"])
    assert.equal((await call("PUT", "/api/secrets/CONNECTOR_MAIL__TOKEN", { value })).status, 400);
  for (const name of ["APP_PASSWORD", "OTHER", "NEW"])
    assert.equal((await call("PUT", `/api/secrets/${name}`, { value: "x" })).status, 409);
  assert.equal((await call("PUT", "/api/secrets/CONNECTOR_MAIL__TOKEN", { value: "Bearer private-mail" })).status, 200);
  await until("it connects", () => status()?.status === "connected");
  assert.deepEqual([...mail.authorizations], ["Bearer private-mail"]);
  assert.equal(collectProblems(app).filter(({ secret }) => secret).length, 0);

  const { body } = await call("GET", "/api/secrets");
  assert.deepEqual(JSON.parse(body) as SecretState[], [
    { name: "CONNECTOR_MAIL__TOKEN", isSet: true, usedBy: ["Connector mail"] },
    { name: "CONNECTOR_UNUSED__TOKEN", isSet: false, usedBy: ["Connector unused"] },
  ]);
});

test("server errors can be dismissed", async (t) => {
  const directory = createDataDirectory(t, { agents: { coder: {} }, secrets: { APP_PASSWORD: "demo" } });
  const { app } = await openTestApp(t, directory, () => ({}));
  const { call } = await openSignedInServer(t, app, "demo");
  t.mock.method(console, "error", () => undefined);
  app.reportError("it broke");
  assert.ok(collectProblems(app).some(({ message }) => message === "it broke"));
  assert.equal((await call("DELETE", "/api/problems")).status, 200);
  assert.ok(!collectProblems(app).some(({ message }) => message === "it broke"));
});
