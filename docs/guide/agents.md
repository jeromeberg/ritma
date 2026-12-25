# Agents

An agent is a directory, `agents/<id>/`, in the data directory. The directory name is its id: lowercase letters, digits and dashes, up to 30 characters.

| File             | Holds                                                         |
| ---------------- | ------------------------------------------------------------- |
| `agent.yaml`     | Name, model, tools, permissions, plugins, connectors, budget  |
| `prompt.md`      | Who the agent is and how it works                             |
| `memory.md`      | What it remembers, see `memory`                               |
| `routines.yaml`  | Work on a schedule or on an event of a plugin, see `routines` |
| `skills/<id>.md` | Instructions for particular kinds of work, see `skills`       |

**Ritma** is your main agent. Its id is `ritma`, whatever you name it, and it is the only one that can hand work to other agents and configure the application.

In the interface, click the title above a chat to open the agent's details. They edit the same files. **New agent** in the sidebar or `/agent` creates one.

## agent.yaml

```yaml
name: Coder
description: Writes and tests code # Ritma reads this to choose an agent
avatar: sidepart
color: violet
model: anthropic/claude-opus-5-6 # provider/model
thinking: medium # off, minimal, low, medium, high
tools: [shell, files, web_search, web_fetch, browser]
network: false # network inside the container
computer: false # a machine that stays, see computer.md
desktop: false # a visible desktop on it, needs computer
plugins: [spreadsheet] # see plugins
connectors: [notes] # see connectors
permissions:
  "mcp__notes__*": ask
  mcp__notes__search: allow
budget:
  turns_per_run: 50
  cost_per_thread: 2 # dollars
  cost_per_month: 30
```

Only `name` and `model` are required.

- **avatar:** the character of the agent, `bob` by default: bob, twintails, long, ponytail, buns, braids, curls, waves, pixie, topbun, puffs, hijab, beret, cat, sidebraid, ringlets, tousled, spiky, sidepart, curlytop, quiff, bowl, curtains, locs, buzz, beanie, cap, mohawk, topknot, shaggy, afro, beard
- **color:** slate, teal, blue, violet, pink, red, orange, green. It colors the hair, the clothes and the background

`icon` from older files is ignored. You can remove it.

## Tools

| Tool            | Gives the agent                                                 |
| --------------- | --------------------------------------------------------------- |
| `shell`         | Commands in its own container                                   |
| `files`         | Listing, reading and writing files in its own container         |
| `web_search`    | Web search, needs a Tavily key                                  |
| `web_fetch`     | Reading web pages                                               |
| `browser`       | A real browser that you can watch and take over                 |
| `build_plugins` | Submitting plugins it wrote in its workspace, for you to review |

Every agent can also edit its own files, read this guide, and start and manage its own threads.

## Permissions

`allow`, `ask` or `deny`, for an exact tool name or a prefix ending in `*`. The most specific rule wins. Without a rule, reading and work in the agent's own workspace are allowed, and everything else asks. `shell` asks when `network` is true.

Changes to settings and routines always ask, whatever the rules say.

**Allow everything** in the agent's details writes the rule `"*": allow`. It also writes `ask` for the plugin and connector tools the agent has at that moment whose names contain delete, remove or send. Tools added later, the shell and the browser are not covered by that, so add your own rules for them.

```yaml
permissions:
  "*": allow
  mcp__calendar__delete_event: ask
```

## What an agent can configure

| Who                     | What                                                    | Approval           |
| ----------------------- | ------------------------------------------------------- | ------------------ |
| Every agent             | Its own prompt, memory and skills                       | No                 |
| Every agent             | Its own `agent.yaml` and `routines.yaml`                | Always             |
| Ritma, in its main chat | `config.yaml`, new agents, and the files of every agent | Always for changes |
| Ritma, in its main chat | Reading another agent's memory                          | Always             |

No agent can read or write `secrets.env`, approve a call, or raise its own budget without you. No agent can install or remove a plugin. Adding a connector, or turning a plugin or connector on or off, is a settings change that you approve. When a change needs a key, the Inbox asks you for it.

Every change is in the agent's History, with who made it, and can be undone.
