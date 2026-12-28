---
description: Install plugins such as Mail, Calendar and Spreadsheets, turn them on for agents, and use their tools
---

# Plugins

A plugin adds a screen to the app, and often tools for agents. You and your agents work on the same data. To only give agents the tools of an outside service, use a [connector](connectors.md).

| Plugin                          | Id            | Does                               |
| ------------------------------- | ------------- | ---------------------------------- |
| [Mail](mail.md)                 | `mail`        | Read and answer e-mail             |
| [Calendar](calendar.md)         | `calendar`    | See and change calendars           |
| [Spreadsheets](spreadsheets.md) | `spreadsheet` | Edit spreadsheets together         |
| [3D viewer](3d-viewer.md)       | `3d-viewer`   | Look at 3D models in the Files tab |

## Install and use

1. Open **Plugins** in the sidebar and click **Install**.
2. Turn it on for each agent that may use it, in the agent's details under **Plugins**.
3. Open the plugin from the sidebar. **Ask an agent** there opens a chat beside it, and the agent knows what you have open.

An agent can also [build a plugin](build-plugins.md) for you. It arrives in the [Inbox](other-features.md#inbox) as a draft, where you can try it, then install or discard it.

On the **Plugins** page you can also turn a plugin off for everyone, update it or remove it. **Remove** keeps its data and keys. **Delete data** deletes the data for good.

## Configuration

In `agent.yaml`:

```yaml
plugins: [spreadsheet]
permissions:
  "mcp__spreadsheet__*": allow
```

`disabled_plugins` in [config.yaml](configuration.md#config-yaml) lists the ids of plugins that are off for everyone.

## For agents

- Tools are named `mcp__<plugin id>__<tool>` and ask by default, see [Permissions](permissions.md).
- Many plugins bring a [skill](skills.md) with the same id. Read it with `read_skill` before using the tools.
- An agent can propose to turn on an installed plugin for itself with `propose_settings_change`. Only the user can install, update or remove one.
- All agents that use a plugin share its data, unless the plugin says otherwise.
- Tools that send or save files need the `files` or `shell` tool. Paths are in the agent's workspace.
- If a plugin fails, its status on the Plugins page says why. It tries again by itself, or at once when the user clicks **Reconnect**.
