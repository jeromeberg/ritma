---
description: Create, change and remove agents, the full agent.yaml reference, and the tools every agent has
---

# Agents

An agent is a permanent assistant with its own chat, prompt, memory, skills, files, tools and budget. For longer work, it starts [threads](threads.md) in the background.

**Ritma** is the main agent: only Ritma can configure the app and give work to other agents.

- **Create one:** click **New agent**, or ask Ritma. A new agent starts with files and web pages, and with web search if its key is set. You can change its tools before you create it.
- **Change it:** click the title above its chat to open its details. **Text config** there shows its files, and **History** undoes changes.
- **Delete it:** click **Delete agent** at the end of **Overview** in its details. Only you can do this, and Ritma cannot be deleted.

Deleting an agent stops its work and removes its settings, memory, skills, routines, computer, snapshots, browser profile and connector sign-ins. It also deletes every file in its workspace for good. Its settings, memory and skills stay in the Git history of `~/.ritma`, and its old chats stay in the search. Its id cannot be used again.

## Files of an agent

An agent is the folder `agents/<id>/` in the [data directory](configuration.md#data-directory). The id is made from its first name, with lowercase letters, digits and dashes, up to 30 characters. An id cannot be used again after the agent is removed. The id of Ritma is always `ritma`.

| File             | Holds                                                      |
| ---------------- | ---------------------------------------------------------- |
| `agent.yaml`     | Settings, below                                            |
| `prompt.md`      | Who the agent is and how it works. Sent with every message |
| `memory.md`      | [Memory](memory.md)                                        |
| `routines.yaml`  | [Routines](routines.md)                                    |
| `skills/<id>.md` | [Skills](skills.md)                                        |

## agent.yaml

```yaml
name: Coder
description: Writes and tests code
avatar: sidepart
color: violet
model: anthropic/claude-opus-5-6
thinking: medium
tools: [shell, files, web_search, web_fetch, browser]
network: false
computer: false
desktop: false
plugins: [spreadsheet]
connectors: [notes]
permissions:
  "mcp__notes__*": ask
  mcp__notes__search: allow
budget:
  turns_per_run: 50
  cost_per_thread: 2
  cost_per_month: 30
```

Unknown settings are refused.

| Setting       | Default  | Meaning                                                                                   |
| ------------- | -------- | ----------------------------------------------------------------------------------------- |
| `name`        |          | Required. The name in the app                                                             |
| `description` | empty    | What the agent is for. Ritma reads it to decide who gets a task                           |
| `avatar`      | `bob`    | See below                                                                                 |
| `color`       | `slate`  | slate, teal, blue, violet, pink, red, orange or green                                     |
| `model`       | default  | `provider/model`. Without it, the [default model](model-providers.md#default-model)       |
| `thinking`    | `medium` | off, minimal, low, medium or high. More is slower and costs more. You can change it for one [chat](chats.md)                          |
| `tools`       | none     | See below                                                                                 |
| `network`     | `false`  | Its container reaches the internet and the local network. The [shell](files.md) then asks |
| `computer`    | `false`  | An [own computer](computer.md) in place of the normal container                           |
| `desktop`     | `false`  | A [desktop](computer.md#desktop) on that computer. Needs `computer: true`                 |
| `plugins`     | none     | Ids of [plugins](plugins.md) it may use                                                   |
| `connectors`  | none     | Ids of [connectors](connectors.md) it may use                                             |
| `permissions` | none     | See [Permissions](permissions.md)                                                         |
| `budget`      | as above | See [Budgets](budgets.md)                                                                 |

| Value in `tools` | Gives the agent                                                           |
| ---------------- | ------------------------------------------------------------------------- |
| `shell`          | [Commands](files.md#shell) in its container                               |
| `files`          | Reading and writing [files](files.md) in its container                    |
| `web_search`     | [Web search](web.md)                                                      |
| `web_fetch`      | Reading [web pages](web.md)                                               |
| `browser`        | A [browser](browser.md)                                                   |
| `build_plugins`  | Submitting [plugins it built](build-plugins.md). Needs `shell` or `files` |

Avatars: bob, twintails, long, ponytail, buns, braids, curls, waves, pixie, topbun, puffs, hijab, beret, cat, sidebraid, ringlets, tousled, spiky, sidepart, curlytop, quiff, bowl, curtains, locs, buzz, beanie, cap, mohawk, topknot, shaggy, afro, beard.

## For agents

Every agent has these tools, without turning them on:

| Tool | Does | Asks the user |
| --- | --- | --- |
| `read_own_file` | Reads its `prompt.md`, `memory.md`, `agent.yaml` or `routines.yaml` | no |
| `edit_own_prompt_or_memory` | Changes its `prompt.md` or `memory.md` | no |
| `propose_settings_change` | Changes its `agent.yaml` or `routines.yaml`, for example to get a tool, a plugin or another model | always |
| `save_routine` | Creates, changes or pauses a [routine](routines.md) | always |
| `read_skill` | Reads one of its [skills](skills.md) | no |
| `save_skill` | Creates or replaces one of its skills | no |
| `delete_skill` | Deletes one of its skills | no |
| `read_documentation` | Reads a page of this guide | no |

Ritma also has these, in its main chat:

| Tool | Does | Asks the user |
| --- | --- | --- |
| `create_agent` | Creates an agent with name, description, avatar, color, model, tools, network, computer, desktop and prompt | always |
| `list_configuration` | Lists `config.yaml` and the files of all agents | no |
| `read_configuration` | Reads one of these files, such as `agents/coder/agent.yaml` | no |
| `change_configuration` | Changes one of these files, or creates a skill | always |
| `read_agent_memory` | Reads the memory of another agent | always |
| `delete_agent_skill` | Deletes a skill of any agent | always |

- The tools that change a file replace one exact piece of text, `old_text`, which must occur once. Leave it empty to add to the end. Read the file first.
- `create_agent` without `tools` gives the agent `files` and `web_fetch`, and `web_search` if its key is set. An empty list gives it none.
- `create_agent` does not set thinking, permissions, budget, plugins or connectors. Set them afterwards with `change_configuration` on the new `agent.yaml`.
- Agents that are not Ritma cannot see or change other agents. Tell the user to ask Ritma.
