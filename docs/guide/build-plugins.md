---
description: Complete reference for building a plugin, with plugin.yaml, the server, the page, its messages, limits and submitting
---

# Build plugins

Agents can build new [plugins](plugins.md): a screen in the app, with or without tools for agents.

1. Turn on **Build plugins** and **Files** or **Shell** in the agent's details under **Tools**.
2. Describe the screen you want, for example "Build a plugin to track my habits".
3. The draft arrives in your [Inbox](other-features.md#inbox). Try it on empty data, then install or discard it.

The rest of this page is the reference for agents and developers.

## For agents

In `agent.yaml`: `tools: [files, build_plugins]`, with `shell` to bundle code or test it.

| Tool | Does | Default |
| --- | --- | --- |
| `submit_plugin` | Sends the plugin in `folder` with its `id` to the user as a draft. Answers with its tools or the error | allow |

1. Write the files in a folder of the workspace.
2. Call `submit_plugin`. The app checks the files and starts the server without network and with placeholder keys.
3. Correct what it reports and submit again. This replaces the draft.
4. Tell the user to review it in the Inbox. Only the user can install or update a plugin.

To change an installed plugin, submit it with the same id and a higher version.

A plugin may have up to 200 files and 20 MB, without links, and offer up to 200 tools. An agent can have 5 drafts waiting. If a plugin with the same id existed before, the review says which data and keys the new one would get.

## Files

A plugin is the folder `plugins/<id>/` in the [data directory](configuration.md#data-directory). The id has lowercase letters, digits and single dashes, up to 30 characters. A plugin and a connector cannot have the same id. `plugin.yaml` and `view.html` are required. Any file that is not in this table is refused, so keep sources and `package.json` in another folder.

| File | Holds |
| --- | --- |
| `plugin.yaml` | Settings, below |
| `server/` | An MCP server that offers the tools, with everything it needs. Nothing is installed later |
| `view.html` | The screen: one file with its scripts, styles and images inside |
| `skill.md` | How agents should use it, in the format of a skill. Agents that use the plugin read it with `read_skill` |
| `README.md` | The description for people, below |
| `images/` | PNG, JPG, GIF or WebP pictures for the description |

```yaml
name: Mail
description: Read and send mail
icon: mail
version: 1.0.0
author: Ritma
website: https://github.com/jeromeberg/ritma # optional
server:
  type: local
  command: node
  args: [server/index.mjs] # the working directory contains server/
  env: { PASSWORD: PLUGIN_MAIL__PASSWORD }
  hosts: ["imap.example.com:993"] # leave out for no network
data: true # keeps files in /data
page: true # view.html is a page
opens: [eml] # file types it opens from the Files tab: after a click on "Open with", or at once without a page. Set page, opens or both
confirm: [send] # calls from the page that the user confirms first
events: [received] # what it can report to wake agents. Needs data: true
```

- **icon:** robot, compass, code, globe, book, pencil, chart, calendar, mail, search, wrench, beaker, music, camera, heart, bolt, cube, branch.
- **version:** three numbers. Raise it with every change you publish. Installing needs a version and an author; a plugin installed before these fields existed keeps working without them.
- **author:** a name of up to 60 characters. Any plugin can claim any name. Only plugins whose files are identical to those that come with the app are marked **Included**.
- **website:** an address that starts with `https://`.
- **hosts:** a list of up to 50 entries as `name:port`, with full domain names and no IP addresses, or `any` for the whole internet. Private and local networks are never reachable.
- **env:** names of variables in `secrets.env`, never values. The names must begin with `PLUGIN_`, the id in capitals with `_` for `-`, and `__`. The Inbox asks for missing values.
- **events:** names with lowercase letters, digits and dashes. An agent wakes only if it uses the plugin and has a routine with `on: mail/received`, see [Routines](routines.md).
- **image:** another Docker image for the server. The standard one has Node.js 24 and Python 3. A draft with its own image is started only when you try it, and never downloads it.
- `env` cannot set variables that affect Docker or the system, such as `PATH`, `HOME` or `HTTP_PROXY`.

## README.md

The description for people. The app shows it on the plugin's description page and when you review a draft. Write pictures as `![A chart](images/chart.png)`, so they also work on GitHub. Pictures from websites and links to web pages are shown as links, other links as text, and HTML is not rendered. It can have up to 100 KB, and pictures count towards the size of the plugin.

## server/

- It speaks MCP over standard input and output. Write logs to standard error.
- It runs as a normal user in a read-only container. It can write to `/tmp`, and to `/data` with `data: true`.
- It must start without network and with placeholder keys, and must report a failed connection from its tools instead of ending.
- It starts again after an update or a restart of the app, so write what matters to `/data` at once.
- Bundle its dependencies into `server/`. Without network, write the protocol by hand, as in the example below.
- If a tool fails, answer with a normal result that has `isError: true` and the reason as text.
- With `data: true` there is one process for everybody. Without it, the page and each agent have their own, so they share no memory.
- Agents see at most 50,000 characters of a result.
- Set `annotations.readOnlyHint` on tools that change nothing. After every other call, open pages are told to refresh.
- Each call from an agent has `_meta["ritma/agent"]` with the agent's id, set by the app. A call without it comes from the page, so from the user. Use this when agents may see different things.
- To wake agents, send the notification `ritma/event` with `{ event, agents }`. `agents` is a list of ids; leave it out for every agent that waits for the event. It carries no content, and the app does not answer. Keep what is new in `/data`, offer a tool that reads it, and send the event again when the server starts and something is still open.
- In the definition of a tool, `_meta.ui.visibility: ["app"]` hides a tool from agents, `["model"]` hides it from the page.
- In the definition of a tool, `_meta["ritma/files"]: ["file"]` means that the argument `file` is a path in the agent's workspace. The server gets `{ name, data }` with the content in base64.
- A result part of type `resource` with a `blob` is saved in the agent's workspace. A file can have up to 10 MB each way. A result can have 20 files and about 14 MB in total; a larger one disconnects the plugin. The approval names the file that is sent. Files need an agent with the `shell` or `files` tool.

## view.html

`view.html` runs in a sandbox. It has no network, cookies, storage, forms, pop-ups or dialogs such as `alert`. It talks to the app with JSON-RPC 2.0 messages through `window.parent.postMessage(message, "*")`, as in MCP Apps. The example at the end shows how to connect.

| Message | Direction | Meaning |
| --- | --- | --- |
| `tools/call` | request | Call a tool of this plugin, by its own name. The answer is the result of the tool, also when it failed with `isError` |
| `ritma/download` `{ name, data }` | request | Offer a file, `data` is an ArrayBuffer. Only right after a click |
| `ritma/save-file` `{ name, data }` | request | Save a new file beside the workspace file that was opened, and get `{ name }`. Fails if none is open |
| `ui/open-link` `{ url }` | request | Open a web address in a new tab. The user sees it and confirms |
| `ui/message` `{ role: "user", content: { type: "text", text } }` | request | Suggest a thread. On the plugin's page the text appears in the chat beside it, only right after a click. The user chooses an agent, can change the text and starts it. What `ui/update-model-context` said is sent along. Send a reference such as a number, not text from outside |
| `ui/update-model-context` `{ content: [{ type: "text", text }] }` | request | Say in up to 2,000 characters what the user has open, with the ids that tools need. Each call replaces the text before, an empty list removes it. It is sent with messages from the chat beside the page, marked as untrusted |
| `ritma/agents` | request | The agents that use this plugin, as `{ agents: [{ id, name }] }` |
| `ui/notifications/host-context-changed` | to the page | The theme changed |
| `ritma/changed` | to the page | A tool changed something. Refresh with a read-only tool. While the user tries a draft, only calls of tools that agents can use count |
| `ritma/open-file` `{ name, data }` | to the page | The user opened a workspace file with this plugin |

Use buttons instead of form submission, and expect the clipboard to work only with keyboard shortcuts.

A file can have up to 25 MB, the arguments of a call about 20 MB, and the text of `ui/message` 10,000 characters.

`hostContext` has `locale`, `timeZone`, `theme` (`light` or `dark`) and `styles.variables`, CSS variables that match the app:

- `--color-background-` with primary, secondary, tertiary, inverse, info, danger, warning, disabled
- `--color-text-` with primary, secondary, tertiary, inverse, info, danger, success, warning, disabled
- `--color-border-` with primary, secondary, tertiary, info, danger, success, warning
- `--color-ring-primary`, `--color-ring-danger`
- `--font-sans`, `--font-mono`, `--font-weight-` with normal, medium, semibold, bold
- `--font-text-` with xs, sm, md, lg, each followed by `-size`
- `--border-radius-` with xs, sm, md, lg, xl, full, and `--border-width-regular`

Show content from outside as text, never as HTML.

## A complete example

A list of habits that the user and agents share. `plugin.yaml`:

```yaml
name: Habits
description: Keep a list of habits
icon: heart
version: 1.0.0
author: ritma
server:
  type: local
  command: node
  args: [server/index.mjs]
data: true
page: true
```

`server/index.mjs`:

```js
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";

const FILE = "/data/habits.json";
const load = () => (existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : []);
const save = (habits) => {
  writeFileSync(`${FILE}.new`, JSON.stringify(habits));
  renameSync(`${FILE}.new`, FILE);
};

const tools = {
  list_habits: {
    description: "List all habits",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true },
    run: () => load(),
  },
  add_habit: {
    description: "Add a habit",
    inputSchema: { type: "object", properties: { name: { type: "string" } }, required: ["name"] },
    run: ({ name }) => {
      if (!name?.trim()) throw new Error("A habit needs a name");
      const habits = [...load(), name.trim()];
      save(habits);
      return habits;
    },
  },
};

function callTool({ name, arguments: values = {} }) {
  try {
    const habits = tools[name].run(values);
    return { content: [{ type: "text", text: JSON.stringify(habits) }], structuredContent: { habits } };
  } catch (error) {
    return { content: [{ type: "text", text: error.message }], isError: true };
  }
}

const methods = {
  initialize: ({ protocolVersion }) => ({
    protocolVersion,
    capabilities: { tools: {} },
    serverInfo: { name: "habits", version: "1.0.0" },
  }),
  ping: () => ({}),
  "tools/list": () => ({ tools: Object.entries(tools).map(([name, { run, ...tool }]) => ({ name, ...tool })) }),
  "tools/call": callTool,
};

const send = (message) => console.log(JSON.stringify({ jsonrpc: "2.0", ...message }));

createInterface({ input: process.stdin }).on("line", (line) => {
  const { id, method, params } = JSON.parse(line);
  if (id === undefined) return;
  if (methods[method]) send({ id, result: methods[method](params ?? {}) });
  else send({ id, error: { code: -32601, message: "Unknown method" } });
});
```

`view.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Habits</title>
    <style>
      body {
        margin: 1.5rem;
        font-family: var(--font-sans);
        color: var(--color-text-primary);
        background: var(--color-background-primary);
      }
    </style>
  </head>
  <body>
    <h1>Habits</h1>
    <ul id="habits"></ul>
    <input id="name" aria-label="New habit" />
    <button id="add">Add</button>
    <p id="error" role="alert"></p>
    <script type="module">
      const element = (id) => document.getElementById(id);
      const pending = new Map();
      let lastId = 0;

      const request = (method, params) =>
        new Promise((resolve, reject) => {
          pending.set(++lastId, { resolve, reject });
          parent.postMessage({ jsonrpc: "2.0", id: lastId, method, params }, "*");
        });

      function applyLook({ theme, styles }) {
        document.documentElement.style.colorScheme = theme;
        for (const [name, value] of Object.entries(styles.variables))
          document.documentElement.style.setProperty(name, value);
      }

      async function callTool(name, values = {}) {
        const result = await request("tools/call", { name, arguments: values });
        if (result.isError) throw new Error(result.content[0].text);
        return result.structuredContent;
      }

      async function attempt(work) {
        try {
          await work();
        } catch (error) {
          element("error").textContent = error.message;
        }
      }

      async function refresh() {
        const { habits } = await callTool("list_habits");
        const items = habits.map((habit) => Object.assign(document.createElement("li"), { textContent: habit }));
        element("habits").replaceChildren(...items);
      }

      addEventListener("message", ({ source, data }) => {
        if (source !== parent) return;
        if (data.method === "ritma/changed") return attempt(refresh);
        if (data.method === "ui/notifications/host-context-changed") return applyLook(data.params);
        const { resolve, reject } = pending.get(data.id) ?? {};
        pending.delete(data.id);
        if (data.error) reject?.(new Error(data.error.message));
        else resolve?.(data.result);
      });

      element("add").addEventListener("click", () =>
        attempt(async () => {
          await callTool("add_habit", { name: element("name").value });
          element("error").textContent = "";
          element("name").value = "";
          await refresh();
        }),
      );

      const { hostContext } = await request("ui/initialize", {
        protocolVersion: "2026-01-26",
        appInfo: { name: "Habits", version: "1.0.0" },
        appCapabilities: {},
      });
      applyLook(hostContext);
      parent.postMessage({ jsonrpc: "2.0", method: "ui/notifications/initialized" }, "*");
      await attempt(refresh);
    </script>
  </body>
</html>
```
