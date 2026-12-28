---
description: Which tools run freely, ask first or are denied, how to write permission rules, and all tool names
---

# Permissions

Permissions decide which tools an agent uses freely, which ask you first, and which it cannot use. Work inside the agent's own container runs freely. What can change something outside asks.

When a tool asks, answer in the chat or in the [Inbox](other-features.md#inbox):

- **Allow once** allows this one call.
- **Always allow** also adds a rule, so the tool stops asking.
- **Deny** refuses it.

Set rules in the agent's details under **Tools**, **Plugins** and **Connectors**. **Allow everything** under **Tools** lets all tools run without asking, except those that always ask, and tools of plugins and connectors with delete, remove or send in their name.

## Configuration

In `agent.yaml`:

```yaml
permissions:
  "*": allow
  shell: ask
  "mcp__notes__*": ask
  mcp__notes__search: allow
```

- A rule is a tool name, or the start of one followed by `*`. Put names with `*` in quotes.
- The value is `allow`, `ask` or `deny`.
- The most specific rule wins, in any order: an exact name first, then the longest start.
- `allow` has no effect on tools that always ask. `deny` works for every tool.

## Defaults

| Tools | Without a rule |
| --- | --- |
| `list_files`, `read_file`, `write_file`, `edit_file` | allow |
| `shell` | allow. With `network` or `computer`: ask |
| `web_search`, `web_fetch` | allow |
| `browser_open`, `browser_read`, `browser_scroll`, `browser_screenshot` | allow |
| `browser_act` | ask |
| `desktop_screenshot` | allow |
| `desktop_act` | ask |
| `mcp__<id>__<tool>`: tools of [plugins](plugins.md) and [connectors](connectors.md) | ask |
| `start_thread`, `list_threads`, `change_thread`, `finish_thread`, `delegate`, `list_agents` | allow |
| `read_own_file`, `edit_own_prompt_or_memory`, `read_skill`, `save_skill`, `delete_skill` | allow |
| `read_documentation`, `list_configuration`, `read_configuration`, `submit_plugin` | allow |
| `propose_settings_change`, `save_routine` | always ask |
| `create_agent`, `change_configuration`, `read_agent_memory`, `delete_agent_skill` | always ask |

## For agents

- To get a rule, propose it for `agent.yaml` with `propose_settings_change`. Ritma does it for other agents with `change_configuration`. The user approves both.
- Threads and routines ask too, and wait for the answer. Before relying on a routine, propose rules for the tools it needs.
- An approval counts for one call, with exactly the values shown.
- If a call is denied, do not look for a way around it.
- `shell` is one tool: single commands cannot be allowed.
- Tool names over 64 characters, or with characters other than letters, digits, `_` and `-`, are shortened and end in a code. The user can set their rule in the app.
- An agent can never read or write keys, approve a call, or install, update or remove a plugin.
