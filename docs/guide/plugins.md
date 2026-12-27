# Plugins

A plugin is made for this app and adds a screen to it, and often tools for agents too. To link agents to an outside service or an existing MCP program, use a connector instead. The **Plugins** page in the sidebar installs them and turns them on or off. Click a name to open its description, with what it may reach, its tools and its files.

## Who can use a plugin

- **You:** a plugin with `page: true` has its own entry in the sidebar. Others show files in the Files tab as soon as you click them.
- **You and an agent together:** **Ask an agent** on a plugin's page opens a chat beside it. It starts a thread, and the page shows what the agent changes. The page can say what you have open, such as a spreadsheet and the selected cells. You see this text above the message field, and it is sent with each message.
- **Agents:** a new plugin is off for every agent. Turn it on in the agent's details under **Plugins**, or in `agent.yaml`:

```yaml
plugins: [spreadsheet]
permissions:
  "mcp__spreadsheet__*": allow
```

A tool is named `mcp__<plugin>__<tool>`. When that is longer than 64 characters or has other characters than letters, digits, `_` and `-`, it is changed and ends in a short code. Choosing a permission in the agent's details writes the exact name. Plugin tools ask until you allow them. The "read only" label comes from the plugin, so it never changes a permission.

Turning a plugin off on the Plugins page stops it everywhere and keeps its data and each agent's choice. It is the list `disabled_plugins` in `config.yaml`. Removing a plugin turns it off for every agent and removes its permission rules. It keeps its data and its keys, and a later plugin with the same id gets both. **Delete data** is separate.

A plugin that keeps data runs once, and everyone who uses it shares that data: you and all agents you turned it on for. Other plugins get a separate connection for each agent.

## Files

A plugin is the directory `plugins/<id>/` in the data directory. The id has lowercase letters, digits and single dashes, up to 30 characters. A plugin and a connector cannot have the same id. `plugin.yaml` and `view.html` are required.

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
author: Ada
website: https://example.com/mail # optional
server:
  type: local
  command: node
  args: [server/index.mjs] # the working directory contains server/
  env: { PASSWORD: PLUGIN_MAIL__PASSWORD }
  hosts: ["imap.example.com:993"] # leave out for no network
data: true # keeps files in /data
page: true # view.html is a page
opens: [eml] # file types it opens from the Files tab: after a click on "Open with", or at once without a page. Set page, opens or both
confirm: [send] # calls from the page that you confirm first
events: [received] # what it can report to wake agents. Needs data: true
```

- **icon:** robot, compass, code, globe, book, pencil, chart, calendar, mail, search, wrench, beaker, music, camera, heart, bolt, cube, branch.
- **version:** three numbers. Raise it with every change you publish. Installing needs a version and an author; a plugin installed before these fields existed keeps working without them.
- **author:** a name of up to 60 characters. Any plugin can claim any name. Only plugins whose files are identical to those that come with the app are marked **Included**.
- **website:** an address that starts with `https://`.
- **hosts:** a list of `name:port`, or `any` for the whole internet. Private and local networks are never reachable.
- **env:** names of variables in `secrets.env`, never values. The names must begin with `PLUGIN_`, the id in capitals with `_` for `-`, and `__`. The Inbox asks for missing values.
- **events:** names with lowercase letters, digits and dashes. An agent wakes only if it uses the plugin and has a routine with `on: mail/received`, see `routines`.
- **image:** another Docker image for the server. The standard one has Node.js 24 and Python 3. A draft with its own image is started only when you try it, and never downloads it.
- `env` cannot set variables that affect Docker or the system, such as `PATH`, `HOME` or `HTTP_PROXY`.

## The description

`README.md` is shown on the plugin's description page and when you review a draft. Agents do not read it. Write pictures as `![A chart](images/chart.png)`, so they also work on GitHub. Pictures from websites and links to web pages are shown as links, other links as text, and HTML is not rendered. It can have up to 100 KB, and pictures count towards the size of the plugin.

## When a plugin fails

Its status shows why. It tries again after 5 seconds, then less often, up to every 10 minutes. **Reconnect** tries at once.

## Building a plugin

An agent with `build_plugins` and `files` or `shell` in its `tools` can build one:

1. Write the files in a folder of the workspace.
2. Call `submit_plugin` with the folder and the id. The app checks the files, starts the server without network and with placeholder keys, and answers with the tools it found or the error.
3. The user finds the draft in the Inbox, can try it on empty data, and installs or discards it. Only the user can install or update a plugin.

A plugin may have up to 200 files and 20 MB, without links, and offer up to 200 tools. An agent can have 5 drafts waiting. If a plugin with the same id existed before, the review says which data and keys the new one would get.

### The server

- It speaks MCP over standard input and output. Write logs to standard error.
- It runs as a normal user in a read-only container. It can write to `/tmp`, and to `/data` with `data: true`.
- It must start without network and with placeholder keys, and must report a failed connection from its tools instead of ending.
- It starts again after an update or a restart of the app, so write what matters to `/data` at once.
- Bundle its dependencies into `server/`.
- Set `annotations.readOnlyHint` on tools that change nothing. After every other call, open pages are told to refresh.
- Each call from an agent has `_meta["ritma/agent"]` with the agent's id, set by the app. A call without it comes from the page, so from the user. Use this when agents may see different things.
- To wake agents, send the notification `ritma/event` with `{ event, agents }`. `agents` is a list of ids; leave it out for every agent that waits for the event. It carries no content, and the app does not answer. Keep what is new in `/data`, offer a tool that reads it, and send the event again when the server starts and something is still open.
- `_meta.ui.visibility: ["app"]` hides a tool from agents, `["model"]` hides it from the page.
- `_meta["ritma/files"]: ["file"]` means that the argument `file` is a path in the agent's workspace. The server gets `{ name, data }` with the content in base64.
- A result part of type `resource` with a `blob` is saved in the agent's workspace. A file can have up to 10 MB each way. A result can have 20 files and about 14 MB in total; a larger one disconnects the plugin. The approval names the file that is sent.

### The page

`view.html` runs in a sandbox. It has no network, cookies, storage, forms, pop-ups or dialogs such as `alert`. In Chromium browsers this was tested, including WebRTC. In Firefox and Safari a harmful page may still be able to send data out through WebRTC, so install only plugins you trust. It talks to the app with JSON-RPC 2.0 messages through `window.parent.postMessage(message, "*")`, as in MCP Apps:

```js
const pending = new Map();
let lastId = 0;
const request = (method, params) =>
  new Promise((resolve, reject) => {
    pending.set(++lastId, { resolve, reject });
    parent.postMessage({ jsonrpc: "2.0", id: lastId, method, params }, "*");
  });
addEventListener("message", ({ source, data }) => {
  if (source !== parent) return;
  if (data.method === "ritma/changed") return refresh();
  const { resolve, reject } = pending.get(data.id) ?? {};
  pending.delete(data.id);
  if (data.error) reject?.(new Error(data.error.message));
  else resolve?.(data.result);
});
const { hostContext } = await request("ui/initialize", {
  protocolVersion: "2026-01-26",
  appInfo: { name: "Mail", version: "1.0.0" },
  appCapabilities: {},
});
parent.postMessage({ jsonrpc: "2.0", method: "ui/notifications/initialized" }, "*");
const { structuredContent } = await request("tools/call", { name: "list_messages", arguments: {} });
```

| Message | Direction | Meaning |
| --- | --- | --- |
| `tools/call` | request | Call a tool of this plugin, by its own name |
| `ritma/download` `{ name, data }` | request | Offer a file, `data` is an ArrayBuffer. Only right after a click |
| `ritma/save-file` `{ name, data }` | request | Save a new file beside the workspace file that was opened |
| `ui/open-link` `{ url }` | request | Open a web address in a new tab. The user sees it and confirms |
| `ui/message` `{ role: "user", content: { type: "text", text } }` | request | Suggest a thread. On the plugin's page the text appears in the chat beside it, only right after a click. The user chooses an agent, can change the text and starts it. What `ui/update-model-context` said is sent along. Send a reference such as a number, not text from outside |
| `ui/update-model-context` `{ content: [{ type: "text", text }] }` | request | Say in up to 2,000 characters what the user has open, with the ids that tools need. Each call replaces the text before, an empty list removes it. It is sent with messages from the chat beside the page, marked as untrusted |
| `ritma/agents` | request | The agents that use this plugin, as `{ agents: [{ id, name }] }` |
| `ui/notifications/host-context-changed` | to the page | The theme changed |
| `ritma/changed` | to the page | A tool changed something. Refresh with a read-only tool. While you try a draft, only calls of tools that agents can use count |
| `ritma/open-file` `{ name, data }` | to the page | The user opened a workspace file with this plugin |

Use buttons instead of form submission, and expect the clipboard to work only with keyboard shortcuts.

`hostContext` has `theme` (`light` or `dark`) and `styles.variables`, CSS variables that match the app. Show content from outside as text, never as HTML.
