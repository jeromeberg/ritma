import assert from "node:assert/strict";
import { test } from "node:test";
import { TOOL_NAMES } from "../src/client/agent/toolDescriptions.ts";
import { sendMessage } from "../src/server/threads/control.ts";
import { createThread } from "../src/server/threads/create.ts";
import { AGENT_TOOLS } from "../src/shared/agents.ts";
import { chatOf, createDataDirectory, openTestApp, until } from "./support/app.ts";

test("permission rules suggest every built-in tool", async (t) => {
  const offered = new Set<string>();
  const directory = createDataDirectory(t, {
    agents: { ritma: { tools: AGENT_TOOLS, computer: true, desktop: true } },
    config: { web_search: { backend: "tavily", api_key_env: "SEARCH_KEY" } },
  });
  const { app } = await openTestApp(t, directory, ({ tools }) => {
    tools.forEach((name) => offered.add(name));
    return { text: "ok" };
  });
  await sendMessage(app, chatOf(app, "ritma").id, "hello");
  createThread(app, { agentId: "ritma", title: "", task: "work", model: null, createdByThread: null });
  await until("the chat and the thread ran", () => offered.has("delegate") && offered.has("finish_thread"));
  const suggested = TOOL_NAMES.filter((name) => !name.endsWith("*"));
  assert.deepEqual([...offered].sort(), suggested.toSorted());
});
