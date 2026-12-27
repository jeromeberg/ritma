# Decisions

Each entry gives the choice and the reason.

## Platform

- **Node runs the TypeScript directly.** Node 22.19 strips types itself, so the server has no build step. Only the client is built. `erasableSyntaxOnly` keeps the code within what Node accepts.
- **`node:sqlite` and `node:test`** instead of a database driver and a test framework.
- **Server-sent events** for the live channel. Data only flows from server to browser; actions are ordinary requests. Browsers reconnect on their own.
- **The `docker` command line** instead of a library. The flags that confine a container are readable in `containers/flags.ts`; a computer adds its own in `containers/computers.ts` and its network block in `containers/guard.ts`.
- **The app in Docker is optional and controls the host's Docker engine** through its socket, instead of running a second engine inside, which would need a privileged container. It works unchanged because nothing uses host mounts or published ports.
- **The app's container uses the host's network.** On a network of its own it would not see the server's interfaces, and an own computer could reach a server's public address.
- **Configuration files are checked once a second** instead of using file watching. Watching missed or merged events on macOS and kept the process alive after a failed start.

## Dependencies not named in the brief

- `@mozilla/readability` and `linkedom` turn a page into readable text. Doing this by hand gives poor results.
- `react-markdown` and `remark-gfm` render replies. They never insert raw HTML. Images are shown as links, and the content security policy blocks remote images, so a reply cannot leak data through an image address.
- `croner` computes the next run of a cron schedule, including timezones and clock changes. It has no dependencies.
- `tailwindcss` and `@tailwindcss/vite` style the interface, and `@fontsource-variable/instrument-sans` is its font. All three are needed only for the build; the font is served locally.
- `yaml`, `zod` and `@fastify/static` read, validate and serve files.

`npm audit` reports `domutils`, used by `linkedom`: a crafted page can use excessive CPU or overflow the stack. No compatible fixed version exists. Pages are therefore parsed in a worker with a time and memory limit, which contains this class of problem whichever parser is used. A test covers it.

## State and recovery

- **Two SQLite files.** `pi-durable` owns its schema, so our tables stay separate. They are linked by conversation id, and submissions carry an idempotent request id, so a crash between the two writes is repaired at startup.
- **Search uses SQLite's own full-text index** in our database, instead of a dependency or a scan of all messages. It stores the texts a second time, which costs disk space but keeps a search within milliseconds.
- **The index is filled when a run ends, not while it writes.** Search then never slows down an answer, and one mark per thread is enough to continue after a crash.
- **Found messages are ordered by time, not by relevance.** You usually look for something recent, and the newest matches are found without rating all of them.
- **Threads are settled from stored state**, because the runtime does not repeat its "run ended" notification after a crash.
- **A work thread ends only through `finish_thread`.** Plain text means the thread is asking you something. The alternative, guessing whether a text is final, fails silently.
- **Each tool declares its effect:** `none`, `workspace` or `outside`. This one property drives both the default permission and what happens when a call is interrupted. An interrupted `outside` call stops the thread and asks you. An interrupted `workspace` call is reported to the model, which can look at its own files.
- **Tool calls run one after another** within a model turn, so approvals and events have a clear order.

## Permissions and isolation

- **Rules are an exact tool name or a prefix ending in `*`.** The most specific rule wins. Without a rule, `outside` asks and everything else is allowed.
- **Always allow writes an ordinary rule** for the exact tool, so there is one place that says what an agent may do. Tools with `alwaysAsks` do not offer it.
- **Allow everything keeps asking for tools named delete, remove or send.** The name is only a hint, so these are rules you can see and change, not a guarantee.
- **Agent containers have no network by default.** With `network: true`, a shell command can change things outside, so `shell` counts as `outside` and asks unless you allow it.
- **The page fetcher runs in the server** and refuses private addresses when connecting, which also covers redirects and DNS changes.
- **`web_search` and `web_fetch` are allowed without asking** because they read. A misled agent could still put data in an address it fetches. Leave these tools out, or set them to `ask`, for agents that hold sensitive files.

## Delegation and time

- **Only the chat of Ritma, the agent with the id `ritma`, can delegate.** It sees names, descriptions, titles and statuses of all agents, and reports only of threads it started. More would break the separation between agents.
- **"Tonight" means the thread starts inside the night window or not at all that night.** If the server is off all night, the thread waits for the next one. It never starts by surprise during the day.
- **Only threads that have not started can be postponed.** Pausing running work would be a second concept.
- **A missed routine runs once, however many times it was missed.** The last check is stored, and each run has a unique origin, so a crash cannot start it twice. A new routine never runs for times before it existed.

## Browser

- **A separate container from the shell**, so a shell command can neither read cookies nor use the browser's network.
- **Chromium runs with `--no-sandbox`.** Its own sandbox needs privileges that the container drops. The container is the boundary: non-root, no capabilities, read-only.
- **One page per agent**, held by one conversation at a time. Two threads sharing a page would disturb each other.
- **`browser_act` asks by default; opening, reading and scrolling do not.** Clicks and typing can buy, send or delete. The approval names the element and the page, as seen by the server.
- **Frames as server-sent events and input as requests** instead of a WebSocket dependency.
- **After a takeover, field values the agent did not type or see before are hidden**, and screenshots are refused while the page shows text you typed.

## Own computer

- **A guard container that stays, instead of a short-lived helper that sets the rules.** The computer cannot start without it, and the guard blocks everything until the app has set the full rules, also when someone starts both by hand. So the rules exist before the computer's first process. A helper would act after the start, when an agent with `sudo` may already have replaced what runs first.
- **The computer never has NET_ADMIN or NET_RAW.** With NET_RAW, packet sockets would go around the filter.
- **No IPv6 at all, and public name servers.** Allowing IPv6 safely needs to know which addresses are private to you. Names go to 1.1.1.1 and 9.9.9.9, because a server's usual resolver is in a blocked range.
- **AUDIT_WRITE is granted** only because `sudo` prints an error without it.
- **Always with network**, so `shell` always counts as `outside`.
- **Snapshots do not contain `/workspace`**, which is a volume. The interface says so.
- **Disk use is measured, not limited.** Docker has no portable limit. The warning at 10 GB counts system changes, workspace and snapshots.

## Desktop

- **Own relay instead of VNC and a client such as noVNC.** The Browser tab already had frames, input and control. A VNC server would add a dependency, a password and a WebSocket.
- **A waiting action is dropped after a takeover**, as in the browser, because it was decided on an old picture.
- **Same memory limit as the computer.** Below 1 GB the desktop refuses to start and says why.

## Files tab and terminal

- **Python in the container** reads the workspace, because the image has it and it handles any file name. An agent that removes Python from its computer loses files, desktop and terminal until a reset.
- **`@xterm/xterm` and `@xterm/addon-fit`** draw the terminal. A terminal emulator is not something to write by hand. They load only when a terminal opens.
- **CodeMirror 6** (`@codemirror/*` and `@lezer/highlight`) edits and colors text files. It works on phones, needs no worker or looser content security policy, and is much smaller than Monaco. It loads only when a text file opens, and each language only when a file needs it.
- **Saving a file can be refused.** You and the agent work on the same files. The app sends the fingerprint of the text you opened, and the container replaces the file only if it still matches. Merging both versions could silently break code. A program that writes in the instant between this check and the replacement can still lose its change, because nothing can lock files against the agent's programs.
- **A saved file is replaced in one step**, so nobody reads half a file. It keeps its mode, and a link keeps pointing to it, but a hard link to the old file is separated.
- **`docker system dial-stdio` instead of `node-pty`**, which is a native module. It also follows the Docker context.
- **One terminal per agent.** Two windows show the same one.
- **A process tree instead of marks in the environment** to find what to stop. Services and `sudo` clear the environment, but cannot leave the tree.

## Skills

- **One Markdown file per skill**, with a description. Only descriptions are always in the prompt, so many skills cost little.
- **Saving a skill does not ask**, like prompt and memory. History shows it and undoes it.

## Ritma configures the application

- **Agents can do what you can in the interface, except enter keys, approve calls and sign in.** Those would remove you from the decisions that protect you.
- **Only Ritma's main chat can configure other agents**, and each change asks. Reading another agent's memory asks too.
- **One tool that edits text files** instead of one per setting. The agent reads the guide in `docs/guide` for the format, and the same validation applies.
- **An approval lapses when its description would now be different.** Otherwise you could approve one change and get another.

## Routines

- **The interface writes cron.** Days and a time are a reading of the same `schedule` field, so there is one format in the file.
- **A paused routine does not make up missed times** when you resume it.
- **A routine reports to the main chat only if you choose it, and starts no run there.** Routines on events could otherwise fill the chat and cost a model call each time.
- **An event of a plugin is a second way to start a routine**, not a new concept. Pausing, models, approvals and the interface stay the same.
- **An event is only a signal.** Its content would put text from outside into a task.
- **Threads of one event routine run one after another.** Two at once would work on the same message, and many events could start many threads.

## Plugins and connectors

- **A plugin extends the app and has a screen. A connector links agents to something outside.** They look different to you: one is installed, the other is set up. For a time every MCP server was a plugin, which mixed the two.
- **One list of connectors with a switch per agent.** MCP servers of a single agent were a second concept for the same thing.
- **Connectors are settings, not folders.** They have no code, page or data to keep.
- **A plugin and a connector cannot share an id**, because tool names, permission rules and sign-ins contain it.
- **Both use the same connection code.** They differ only in where the server comes from.
- **A plugin with data is shared by the agents that use it.** You and several agents can then work on the same spreadsheet. For separate data, install a copy under another id.
- **Pages and agents use the same tools**, so there is one source of truth.
- **Pages speak MCP Apps**, the MCP extension for interfaces, with a few additional `ritma/` messages for files and refreshing.
- **Plugins learn which agent calls, connectors do not.** A connector is an outside service and does not need to know your agents.
- **Agents cannot wake each other.** A plugin can offer a tool that hands one of its items to an agent. That passes on a reference, not instructions.
- **A page can suggest a link or a thread, and you confirm it.** An address or a task could otherwise carry data out or give orders in your name.
- **A page is one file in a sandboxed frame** and is served with `Connection-Allowlist: ()`, because a content security policy does not stop WebRTC.
- **Listed hosts are forwarded instead of filtered by address.** Addresses behind a name change, and an open DNS would be a way out.
- **Keys carry the name of the plugin or connector.** Otherwise one could ask for a provider key under a harmless label.
- **Agents submit drafts, only you install.** An approval of a tool call would show too little for a whole program.
- **The author of a plugin is only a claim.** The app marks a plugin as included by comparing its files, not by its author.
- **A description loads only pictures from the plugin itself.** A picture from a website would tell that website when you open the page.
- **Installing needs a version**, so that updates from outside can be compared later. Plugins installed before that still load without one.
- **Images are built without network**, so what runs is what was reviewed.
- **IronCalc for spreadsheets.** It has formulas, XLSX and the exchange of changes in one open-source library. Its version is below 1.0, so it is pinned exactly and an XLSX copy is kept.
- **Mail and Calendar remember what they fetched, in memory only.** A page shows the last known content at once and then loads the current one. Message texts and events are downloaded again only when they changed. Nothing is written to disk, so your mail is not stored on the server. Agents always get current data.
- **A sign-in belongs to one agent, connector and address**, so agents stay separate.
- **Sign-in uses the MCP SDK and needs servers that let applications register themselves.** Entering a client id by hand is not supported.
- **Keys missing in `secrets.env` go to the Inbox** instead of failing in a log.

## Self-improvement

- **Two edit tools, split by risk.** Prompt and memory change directly, settings and routines always ask. You approve the resulting lines, with the lines around them.
- **Memory has a hard limit.** The agent sees how full it is, and an edit over the limit is refused, so it has to condense.
- **Undo merges** instead of restoring an old file, so later changes survive. If both touch the same lines, it refuses.

## Agents and chat

- **Icons are built-in drawings and named colors**, so nothing has to be uploaded, served or checked, and both themes stay readable.
- **A new agent cannot take an id that ever had a chat.** It would inherit that chat, its files and its browser sign-ins.
- **New agents start without tools or container network** unless you tick a tool. Only Ritma has a tool to create agents, and it asks.
- **`/clear` hides the past from the model, not from you.** It is refused while the agent works, and in work threads, where it would remove the task.
- **Attachments travel as base64 in the message request**, which avoids a multipart dependency. With 5 files of 10 MB the overhead does not matter.
- **Files are never overwritten.** A second `notes.txt` becomes `notes-1.txt`.
- **Files saved in a workspace are not marked as outside content** when the agent opens them later. The permission check contains what they could cause.

## Quick chats

- **A profile in code instead of an optional agent.** Prompts, tools, budgets and recovery work as for an agent, without a special case in each.
- **The profile belongs to the kind of thread, not to its id.** A tool that names `~quick` as an agent finds nothing.
- **They expire instead of being deleted**, because Pi cannot delete conversations. The guide says that the text stays on disk.
- **Expiry is computed from stored times**, so it needs no timer and is right after a restart.
- **Only web tools.** Everything else belongs to an agent. Both tools only read, so a quick chat never waits for an approval.
- **The monthly limit is the default of an agent and has no setting.** It is only a guard against a surprise.

## General settings

- **Keys can be written from the interface but never read back.** The server only says whether a key is saved. This protects against a glance or a leaked response, not against someone who is signed in: they could point a provider at their own server.
- **The login password is not editable there**, and no provider, plugin or connector may use `APP_PASSWORD` as its key.
- **Removing a provider deletes its key** unless another part of the configuration uses the same variable.
- **The provider forms edit `config.yaml` in place** and keep your comments. Rare options, such as prices, stay in the file editor next to them.

## Money

- **Cost limits are checked between model turns**, so one response can overshoot.
- **Continuing a paused thread grants the same allowance again.** The monthly limit has to be raised in `agent.yaml`.
- **Unknown cost stays unknown.** It is never counted as zero in the interface, but a cost limit cannot act on it. The turn limit still applies.
- **ChatGPT sign-in shows an unknown cost**, because a subscription has no price per token.
- **A Claude subscription token goes in the Anthropic key field** and is recognised by its prefix, so there is no extra setting. Its cost is unknown for the same reason.
- **OpenAI is either an API key or ChatGPT sign-in**, not both at once, because Pi stores one credential per provider.
- **Answering a paused thread can briefly exceed the running-thread limit.** Your answer should not wait in a queue.

## Known limits

- Docker volumes have no disk quota.
- A locked container with `network: true` can reach services on the host and local network. An own computer cannot.
- An own computer shares the kernel with the server. Root inside it is held back by capabilities and seccomp, not by a virtual machine.
- The block covers private ranges and the networks on the server's own interfaces. It does not know the public address of your router. If your router sends that address back inside, a computer can reach the ports you forward there. The same goes for non-private networks behind a VPN route.
- The browser reaches the internet and also the host and local network.
- That a plugin page cannot send data out was tested in Chromium only. Firefox and Safari may allow WebRTC.
- A plugin or connector with `hosts: any`, or a remote service, can send what it is given anywhere.
- Hiding what you typed works on the literal text, also when URL-encoded or JSON-escaped. If a site changes it, for example by formatting a phone number or showing an account name after sign-in, the agent can read that as page content. Text inside frames from other sites is only covered by what you typed, not by the check of field values.
- An agent can change its own prompt without asking, so a misled agent could make bad instructions last. History shows it and undoes it.
