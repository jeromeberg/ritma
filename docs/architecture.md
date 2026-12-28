# Architecture

One Node.js process serves the API, the live event stream and the built web client. Docker runs everything an agent executes. There is no other service. The process itself runs on the host or, with `compose.yaml`, in a container that controls the same Docker engine.

## Data model

Text files hold configuration, SQLite holds activity.

| Where | What | Written by |
| --- | --- | --- |
| `<data dir>/config.yaml`, `agents/<id>/*`, `plugins/<id>/*` | Configuration and installed plugins, versioned in the data directory's own Git repository | You, in the interface or an editor; agents, through the self-edit tools |
| `<data dir>/secrets.env` | Provider keys, plugin and connector keys, the login password | You, in the interface or an editor |
| `<data dir>/state/ritma.sqlite` | Threads, approvals, usage ledger, events, routine checks, bookmarks, search index | `src/server/store` |
| `<data dir>/state/pi.sqlite` | Messages, model turns, tool calls, checkpoints | `pi-durable`, only through `src/server/runtime` |
| `<data dir>/state/mcp-sign-ins.json` | Tokens of connectors you signed in to | `src/server/mcp` |
| `<data dir>/state/plugin-drafts/<id>/` | Plugins that agents submitted for your review | `submit_plugin` |
| Docker volume per agent | The agent's workspace | The agent |
| Second volume, for agents with a browser | The Chromium profile | The browser |
| Docker volume per plugin that keeps data | For example spreadsheets | The plugin |
| Docker container and images `ritma-snapshot`, for agents with a computer | Its system and snapshots | The agent; you |

**Everything is a thread.** The `threads` table has three kinds of row: `chat`, the one permanent conversation of an agent, `work`, a task with a status, and `quick`, a temporary chat without an agent. All have the same messages, inspector, cost and approvals.

```text
threads    id, agent_id, kind, title, conversation_id, created_by, model,
           status (todo | doing | done), outcome (succeeded | failed | cancelled),
           report, needs_you, cost_allowance, not_before, night, queue, newest_indexed,
           created_at, started_at, finished_at
approvals  id, thread_id, call_task_id, tool, arguments, detail, status, decided_at
usage      thread_id, agent_id, at, model, tokens, cost (null when unknown)
events     thread_id, at, type, data
routine_checks  the last time each routine was checked
bookmarks  thread_id, message_id, message_at, excerpt, created_at
message_search  full-text index: text, thread_id, at; the row id is the message id
```

A bookmark stores only an excerpt. The Bookmarks page reads the full messages from `pi.sqlite` when it opens, and shows the excerpt if one cannot be read.

`needs_you` is null or a reason: a question, a reached budget, an uncertain tool call, or an error. A pending approval also counts as needing you; it is derived from the `approvals` table, never copied.

A thread is settled from stored state, not from a notification: "the run is over, so what does the record say?" The same function runs when a run ends and once at startup, so a crash between the two loses nothing.

## Modules

```text
src/shared     types used by both server and client
src/server
  config       read, validate and version the text files
  store        the SQLite tables above
  runtime      the only place that imports Pi; exposes a small interface of our own
  threads      thread lifecycle: start, message, settle, cancel, budgets, reports, postponing, routines
  permissions  the single allow / ask / deny decision
  tools        built-in tools: shell, files, web, browser, desktop, skills, self-edit, routines, thread tools, configuration, documentation
  containers   Docker commands and flags, computers with their network guard, supervised programs
  files        reading and writing a workspace, run inside the container
  live         what the browser and the desktop share: stream, input, who has control
  browser      one session per agent: commands and privacy
  desktop      one session per agent: start, stop, relay
  terminal     one session per agent: shell, viewers, end
  mcp          connections, tools and sign-ins of plugins and connectors
  plugins      calls from pages, drafts, bundled plugins
  http         login, routes, event stream
src/client     React interface
  shell        sidebar and drawers
  chat, panel  the conversation and the panel next to it
  agent        an agent's details
  inbox, routines, bookmarks, general    the pages
  search       the search dialog
  plugins      the Plugins page, plugin screens and drafts
  connectors   the Connectors page
  servers      status and keys, shown for plugins and connectors
  ui           shared controls
docs/guide     how to use and configure the application, for you and for agents, published as a website
```

`runtime` knows nothing about agents, budgets or permissions. It is given callbacks: which tools and prompt a conversation has, whether a call may run, and what to do when a run ends.

## Time

Every ten seconds, and once at startup, the server looks for routines that became due and for waiting threads that may start. A thread waits because of the running-thread limit, a chosen time, or the night window.

## Configuration changes

Every change made by the interface or an agent goes through one queue in `config/store.ts`: commit your pending edits, compute the new text, validate it, write it, commit it with its author. An invalid result changes nothing. `connections.ts` turns the provider forms into such edits of `config.yaml`; keys go to `secrets.env`, which is never versioned. `newAgent.ts` creates an agent's files through the same queue. Undoing is a three-way merge that becomes a new change by you.

An agent reaches this queue through three groups of tools. `tools/skills.ts` and the free part of `tools/selfEdit.ts` change its own skills, prompt and memory. The guarded part of `selfEdit.ts` and `tools/routine.ts` change its own settings and routines and always ask. `tools/configuration.ts` exists only in Ritma's main chat, reaches the files of every agent and `config.yaml`, and always asks before a change.

An approval for a file shows the difference between the current file and the result. The description is computed again when you allow the call; if it is no longer the same, the call is refused.

## The Inbox

The Inbox is a view, not a table. It is computed from pending approvals, threads that need you, configuration problems, missing keys, connectors that need a sign-in, and plugin drafts.

## Search

`message_search` holds a copy of what you and the agents wrote, taken from the messages in `pi.sqlite`. When a run ends, the messages after `threads.newest_indexed` are added, and the mark moves in the same transaction. After each start, the same step runs over all threads in the background, page by page. This fills the index the first time and repairs it after a crash.

The interface receives only unfinished threads and the newest 200 finished ones. It asks for an older thread when you open it.

## Quick chats

A quick chat runs with a profile made in code, `threads/quickChats.ts`, instead of an agent. `findAgent` returns it for threads of the kind `quick` and for nothing else, so it is in no list of agents and no tool can reach it. Its id `~quick` is not a valid agent id. The row is created together with the first message, and removed again if that message is refused.

While an answer is being written, the thread is `doing`; afterwards it is `done` with a time. It counts as expired 24 hours after that time, or after the last event if it stopped at an error. Nothing is stored for this. `threads/lookup.ts` treats an expired chat as gone, and the check every ten seconds tells open pages. The rows and the messages in `pi.sqlite` stay.

## Attachments and clearing

Attached files arrive with the message, are checked first, and are then copied into the agent's container through `docker exec`. Images are decoded and resized before they enter the conversation, which is also where the interface reads them back from. No attachment is stored anywhere else.

`/clear` appends a reset to the conversation. The model's context starts after it; the record before it stays.

## Browser

The browser runs in its own container. A small relay inside it connects to agent-browser's local stream and speaks JSON lines over `docker exec`, so no port is published. Frames reach the interface as server-sent events; your input travels as ordinary requests.

While you have control, agent calls wait. When you return it, the waiting call is not performed. The agent gets a fresh view and decides again.

## Workspace files

The Files tab never touches the host's file system. A small Python program runs in the agent's container for each request, resolves the path there and refuses anything outside `/workspace`. Downloads get an attachment disposition, `nosniff` and their own content security policy, so nothing an agent wrote runs in the app's origin.

## Computers

A computer is a normal container that is stopped instead of removed. It has its own label, so the clean-up of locked containers does not touch it. It joins the network namespace of a second container, the guard:

```text
own bridge network -- guard (NET_ADMIN, read-only, trusted image) -- computer (no NET_ADMIN, sudo)
```

For each start: start the guard, set the firewall rules in one transaction, then start the computer. If the rules fail, the computer stays off. Docker itself refuses to start a computer whose guard is not running. The rules drop all IPv6, private and special IPv4 ranges, and the networks the server is on.

Changed limits are applied with `docker update`. Snapshots are `docker commit`. If the guard is lost, the computer is committed and recreated on a new one.

## Desktop

The desktop is Xvfb with a light window manager, inside the computer. A Python relay over `docker exec` sends a JPEG when the picture changed and carries out input. It speaks the same JSON lines as the browser relay, so stream, control and client code are shared.

## Terminal

Docker's own API gives a real terminal: the server talks to it through `docker system dial-stdio`, so no native module or port is needed. Output travels as server-sent events, input as requests. The last 256 KB are kept in memory for a reload.

Terminal and desktop programs run under a small supervisor that adopts every process started below it, also detached ones, and kills them all when it ends.

## Plugins and connectors

A plugin is a directory made for this app: a manifest, a page and, if it needs them, an MCP server and a skill. A connector is an entry in `config.yaml` that names an MCP server made by someone else: a remote service, or a program that runs here. Both become a server source in `mcp/sources.ts`. From there on they share connections, containers, network rules and permissions.

```text
agent -- permissions/decide.ts -- connection -- container of the plugin or connector -- guard -- listed hosts
                                            \- remote service of a connector
page  -- sandboxed frame -- app client -- http/pluginScreens.ts -- the same plugin
```

A plugin's server runs from an image built without network from the installed files. A plugin with data runs once and has a volume. Others, and all connectors, run once per agent. After a call that may have changed something, a counter in the state goes up and open pages are told to refresh.

A plugin or connector with a list of hosts joins the network namespace of a guard, like a computer. There the listed names point to loopback addresses, where a small forwarder passes the encrypted connection on. Its user can reach nothing else, not even DNS. The rules are set before it starts.

The app adds the id of the calling agent to each call of a plugin tool, never to a connector. A plugin with data can so decide what each agent may see. A call from its page has no agent.

A plugin can report an event it declared. `threads/wake.ts` starts the routines that wait for it. These threads share a `queue`: one runs, one waits, and further events change nothing. The event carries no content, so nothing from outside enters a task.

An agent submits a plugin from its workspace. The files are read inside its container, checked, stored as a draft and started once without network, keys or data. Installing copies exactly the files with the hash you reviewed.

The chat beside a plugin's page is an ordinary thread. What the page says it shows travels as a note on the message, marked as untrusted. For the first message, the note is kept in the thread's `created` event until the thread starts.

A description page shows the plugin's `README.md`. Its pictures come from `http/pluginImages.ts`, which serves only the listed picture files, with a fixed image type and a policy that runs nothing.

## Trust boundaries

1. **Browser to server.** Every route except login and the MCP sign-in return address needs the session cookie. The check uses the matched route, never the raw address. State-changing requests must come from the app's own origin.
2. **Model to tools.** Model output is untrusted. Every tool call passes one check in server code (`permissions/decide.ts`) before it runs. The prompt is never relied on.
3. **Agent container to host.** Non-root, no capabilities, no Docker socket, no host mounts, resource limits, and no network unless the agent's configuration turns it on. Provider keys and the data directory never enter it. A computer is weaker on purpose: the agent can become root inside it, with a short list of capabilities and without `no-new-privileges`. It still has no host mounts, no Docker socket and no network administration.
4. **Agent to agent.** Each agent has its own container, volume and network. Tools are bound to the calling agent in server code; no tool takes the caller's identity from the model. `delegate` and Ritma's configuration tools name another agent as their target.
5. **Plugin or connector to everything else.** A local server runs in a separate container, so an agent's shell cannot read its keys, and it sees no workspace, provider key or data directory. It can only ask for keys that carry its own name. Tokens from a sign-in are bound to the agent, the connector and its address. Agents that use a plugin with data share that data.
6. **Outside content to model.** Web pages, search results, plugin results and attached text are wrapped and labelled as data. This lowers the risk of prompt injection; boundary 2 is what contains it.
7. **Server-side fetching.** The page fetcher runs in the server, so it refuses private and local addresses, checked at connection time.
8. **You to browser.** What you type is kept in memory only, to remove it from everything the agent receives. It is never logged, stored or sent to a model. Desktop and terminal input is not logged either, but the agent can read what is on that machine.
9. **Agent to configuration.** Every change except to its own prompt, memory and skills always asks and shows the exact difference. No permission rule can turn that off. No agent tool installs a plugin, and an agent can add a connector only through such a change.
10. **Plugin page to app.** A page runs in a sandboxed frame with an origin of its own, without cookies, storage or network. It reaches the app only through messages, and only the tools of its own plugin. Calls that the manifest lists under `confirm` open a dialog of the app.

## Recovery

`pi-durable` commits every step before showing it. After a restart, runs continue and completed tool calls are never repeated. A call that was cut off reruns only if it is declared safe to repeat. If it could have changed something outside the workspace, the thread stops and asks you instead of letting the model guess.
