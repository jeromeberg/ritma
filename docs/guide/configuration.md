---
description: Where settings, files and keys are, how changes apply and are undone, with the full config.yaml reference
---

# Configuration

Everything you set in the app is stored in text files. Change settings for all agents in **General settings**, or ask Ritma. Settings of one agent are in its details. **Text config** in both places shows the files.

## Data directory

Everything is in `~/.ritma` on the server:

| Path            | Holds                                                         |
| --------------- | ------------------------------------------------------------- |
| `config.yaml`   | General settings, below                                       |
| `secrets.env`   | Keys and the password, as `NAME=value`. Agents cannot read it |
| `agents/<id>/`  | The files of each [agent](agents.md#files-of-an-agent)        |
| `plugins/<id>/` | Installed [plugins](plugins.md)                               |
| `state/`        | Conversations and other data. Do not edit it                  |

- An agent's prompt, profile, tools and limits, and the General, Chats and Limits tabs of the general settings, are saved as soon as you change them, and text once you leave the field. Keys, skills, dialogs and files under **Text config** have a button.
- A saved change applies within two seconds, without a restart.
- A file with a mistake is not used: the last valid version stays, and the [Inbox](other-features.md#inbox) shows the error.
- Changes are recorded with Git in this folder, except keys and `state/`. **History** in an agent's details undoes changes to that agent.

## config.yaml

The settings for the whole app. All parts are optional, and unknown settings are refused.

```yaml
timezone: Europe/Paris
night_window: { start: "01:00", end: "07:00" }

providers:
  anthropic:
    api_key_env: ANTHROPIC_API_KEY

web_search:
  backend: tavily
  api_key_env: TAVILY_API_KEY

default_model: anthropic/claude-opus-5-6
temporary_chats:
  model: anthropic/claude-haiku-5-5

connectors: {}
disabled_plugins: []

limits:
  running_threads: 3
  memory_characters: 8000
  container: { memory: 2g, cpus: 2, processes: 512 }
```

| Setting                      | Default        | Meaning                                                          |
| ---------------------------- | -------------- | ---------------------------------------------------------------- |
| `timezone`                   | `Europe/Paris` | For routines, the night window and monthly budgets               |
| `night_window`               | 01:00 to 07:00 | When [threads](threads.md) for `tonight` start. Quote times      |
| `providers`                  | none           | See [Model providers](model-providers.md#configuration)          |
| `web_search`                 | none           | See [Web](web.md#web-search)                                     |
| `default_model`              | Ritma's model  | For agents without a model of their own, and quick chats         |
| `temporary_chats.model`      | default model  | The model of [quick chats](chats.md#quick-chats)                 |
| `connectors`                 | none           | See [Connectors](connectors.md)                                  |
| `disabled_plugins`           | none           | Ids of installed [plugins](plugins.md) that are off for everyone |
| `limits.running_threads`     | 3              | Threads that run at once, from all agents together               |
| `limits.memory_characters`   | 8000           | Size of each agent's [memory](memory.md)                         |
| `limits.container.memory`    | `2g`           | Memory of each container, a number with `m` or `g`               |
| `limits.container.cpus`      | 2              | Processor cores of each container                                |
| `limits.container.processes` | 512            | Processes in each container                                      |

## Keys

Keys are only in `secrets.env`. Other files hold the name of the variable, such as `ANTHROPIC_API_KEY`. The [Inbox](other-features.md#inbox) asks you for a missing value, and agents can never read or write one.

## For agents

| Tool | Does | Who has it | Asks the user |
| --- | --- | --- | --- |
| `read_own_file` | Reads the agent's own files | every agent | no |
| `propose_settings_change` | Changes the agent's own `agent.yaml` or `routines.yaml` | every agent | always |
| `list_configuration` | Lists `config.yaml` and the files of all agents | Ritma, in its main chat | no |
| `read_configuration` | Reads one of these files | Ritma, in its main chat | no |
| `change_configuration` | Changes one of these files by replacing one exact piece of text | Ritma, in its main chat | always |

- Read the file before a change. `old_text` must occur exactly once. Leave it empty to add to the end.
- Only Ritma can see or change `config.yaml`. Other agents tell the user to ask Ritma.
- Write only names of variables for keys, never values.
- The format of each file is on its own page: [agent.yaml](agents.md#agent-yaml), [routines.yaml](routines.md#configuration), [skills](skills.md#configuration) and [memory](memory.md#configuration).
