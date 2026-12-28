import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import type { App } from "../src/server/app.ts";
import { describeState } from "../src/server/http/state.ts";
import type { ScriptedRequest } from "../src/server/runtime/scripted.ts";
import { safeName } from "../src/server/threads/attach.ts";
import { PIXEL } from "./support/pixel.ts";
import { runAs } from "./support/shell.ts";
import { chatOf, createDataDirectory, lastMessage, openTestApp, until } from "./support/app.ts";
import { startEndpoint } from "./support/endpoint.ts";
import { openSignedInServer } from "./support/server.ts";

const encode = (content: string | Uint8Array) => Buffer.from(content).toString("base64");
const attachment = (name: string, content: string | Uint8Array, type = "text/plain") => ({
  name,
  type,
  data: encode(content),
});
const picture = { name: "dot.png", type: "image/png", data: PIXEL };

async function userMessages(app: App, agentId: string) {
  const { conversationId } = chatOf(app, agentId);
  if (conversationId === null) return [];
  const { messages } = await app.runtime.messagesBefore(conversationId, undefined);
  return messages.flatMap((message) => (message.type === "user" ? [message] : []));
}

test("file names are cleaned", () => {
  assert.deepEqual(safeName("../../etc/pass wd.txt"), { stem: "etc-pass wd", extension: ".txt" });
  assert.deepEqual(safeName("-rf\n$(id)`x`.tar.gz"), { stem: "rf-id-x-.tar", extension: ".gz" });
  assert.deepEqual(safeName("..."), { stem: "file", extension: "" });
  assert.deepEqual(safeName("été.PDF"), { stem: "été", extension: ".PDF" });
  assert.equal(safeName("é".repeat(300)).stem.length, 60);
});

test("an agent without a workspace gets images and text, and nothing else", async (t) => {
  const endpoint = await startEndpoint(t, () => ({ text: "ok" }));
  const directory = createDataDirectory(t, {
    agents: { helper: {}, blind: { model: "local/small" } },
    config: { providers: { compatible: { local: endpoint.provider } } },
    secrets: { APP_PASSWORD: "demo" },
  });
  const requests: ScriptedRequest[] = [];
  const { app } = await openTestApp(t, directory, (request) => {
    requests.push(request);
    return { text: "ok" };
  });
  const { server, call } = await openSignedInServer(t, app, "demo");
  const url = `/api/threads/${chatOf(app, "helper").id}/messages`;
  const send = (files: object[], text = "") => call("POST", url, { text, files });

  assert.equal((await send([attachment("notes.txt", "remember the milk"), picture], "look")).status, 200);
  const { text } = lastMessage(await until("the model is asked", () => requests[0]));
  assert.match(
    text,
    /^look[^]*Attached file: notes\.txt\n<untrusted-data id="\w+" source="notes\.txt">\nremember the milk\n[^]*Attached image: dot\.png\[image\]$/,
  );
  const [message] = await userMessages(app, "helper");
  assert.deepEqual([message?.text, message?.attachments.length, message?.images], ["look", 2, 1]);

  const image = await call("GET", `${url}/${message!.id}/images/0`);
  assert.deepEqual(
    [image.status, image.headers["content-type"], image.raw.toString("base64")],
    [200, "image/png", PIXEL],
  );
  assert.equal((await call("GET", `${url}/${message!.id}/images/1`)).status, 404);
  assert.equal((await server.inject({ url: `${url}/${message!.id}/images/0` })).statusCode, 401);
  const other = `/api/threads/${chatOf(app, "blind").id}/messages`;
  assert.equal((await call("GET", `${other}/${message!.id}/images/0`)).status, 404);

  assert.match(
    (await send([attachment("a.pdf", new Uint8Array([37, 80, 0, 255]), "application/pdf")])).body,
    /cannot open a\.pdf/,
  );
  assert.match((await send([attachment("long.txt", "x".repeat(100_001))])).body, /cannot open long\.txt/);
  assert.match((await send([{ ...picture, data: encode("not an image") }])).body, /could not be read as an image/);
  assert.match((await call("POST", other, { text: "", files: [picture] })).body, /cannot read images/);
  assert.equal((await send([])).status, 400);
  assert.equal((await send(Array.from({ length: 6 }, () => picture))).status, 400);
  assert.equal((await send([attachment("big.bin", new Uint8Array(10 * 1024 * 1024 + 1))])).status, 400);
  assert.equal((await send([{ ...picture, data: "???" }])).status, 400);
  assert.equal((await userMessages(app, "helper")).length, 1);

  assert.equal((await send([picture])).status, 200);
  await until("the default text is used", async () =>
    (await userMessages(app, "helper")).some((each) => each.text === "See the attached files."),
  );
});

test("files are saved in the agent's own workspace without overwriting", async (t) => {
  const directory = createDataDirectory(t, {
    agents: { alice: { tools: ["files"] }, bob: { tools: ["shell"] } },
    secrets: { APP_PASSWORD: "demo" },
  });
  const { app, close } = await openTestApp(t, directory, () => ({ text: "ok" }));
  t.after(async () => {
    const { instance } = app.containers;
    await close();
    execFileSync("docker", ["volume", "rm", `ritma-${instance}-alice`, `ritma-${instance}-bob`], { stdio: "ignore" });
  });
  const { call } = await openSignedInServer(t, app, "demo");
  const run = (agentId: string, command: string) => runAs(app, agentId, command);

  const binary = Uint8Array.from({ length: 10 * 1024 * 1024 }, (_, index) => (index * 31) % 256);
  const files = [
    attachment("data.bin", binary, "application/octet-stream"),
    attachment("a b.txt", "first"),
    attachment("../a b.txt", "second"),
    picture,
  ];
  const sent = await call("POST", `/api/threads/${chatOf(app, "alice").id}/messages`, { text: "keep these", files });
  assert.equal(sent.status, 200, sent.body);
  assert.equal(describeState(app).agents.find(({ id }) => id === "alice")?.workspaceChanges, files.length);
  const [message] = await until("it is stored", async () =>
    (await userMessages(app, "alice")).length > 0 ? userMessages(app, "alice") : undefined,
  );
  assert.deepEqual(message?.attachments, [
    "Attached file: data.bin, saved as uploads/data.bin",
    "Attached file: a b.txt, saved as uploads/a b.txt",
    "Attached file: a b.txt, saved as uploads/a b-1.txt",
    "Attached image: dot.png, saved as uploads/dot.png",
  ]);
  const { stdout } = await run(
    "alice",
    'cat "uploads/a b.txt" "uploads/a b-1.txt"; sha256sum uploads/data.bin | cut -c1-64; base64 -w0 uploads/dot.png',
  );
  const expected = execFileSync("shasum", ["-a", "256"], { input: binary, encoding: "utf8" }).slice(0, 64);
  assert.equal(stdout, `firstsecond${expected}\n${PIXEL}`);
  assert.equal((await run("bob", "find /workspace -name 'data.bin' -o -name '*.txt'")).stdout, "");
});
