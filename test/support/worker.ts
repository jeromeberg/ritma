import { openApp } from "../../src/server/app.ts";
import { createThread } from "../../src/server/threads/create.ts";
import { createScriptedProvider } from "../../src/server/runtime/scripted.ts";
import { sendOnceScript } from "./scripts.ts";

const dataDirectory = process.argv[2]!;
const app = await openApp({ dataDirectory, extraProviders: [createScriptedProvider(sendOnceScript)] });
process.stdout.write("open");
if (!app.store.threads.byOrigin("worker")) {
  createThread(app, {
    agentId: "mailer",
    title: "Send it",
    task: "send the message",
    model: null,
    createdByThread: null,
    origin: "worker",
  });
}
