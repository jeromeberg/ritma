---
description: Link agents to outside services and programs through MCP, with all connector settings
---

# Connectors

A connector links agents to an outside service or program that has an MCP server, a common standard for tools of AI agents. Unlike a [plugin](plugins.md), it adds no screen to the app.

1. Ask Ritma to add one, or open **Connectors** in the sidebar. Click **Connect a service** for an address, or **Add a program** for a command that runs on your server.
2. Enter the key if it needs one, or click **Sign in** when the button appears.
3. Turn it on in the agent's details, under **Connectors**.

## Configuration

In [config.yaml](configuration.md#config-yaml), with a service and a program as examples:

```yaml
connectors:
  notes:
    name: Notes
    description: Read and write notes
    icon: book
    server:
      type: http
      url: https://notes.example.com/mcp
      headers: { Authorization: CONNECTOR_NOTES__AUTHORIZATION }
  github:
    name: GitHub
    server:
      type: local
      command: npx
      args: [-y, some-mcp-server]
      env: { TOKEN: CONNECTOR_GITHUB__TOKEN }
      hosts: any
```

The key, such as `notes`, is the id: lowercase letters, digits and single dashes, up to 30 characters. A plugin and a connector cannot have the same id.

| Setting | Meaning |
| --- | --- |
| `name` | Required. Up to 60 characters |
| `description` | Up to 500 characters |
| `icon` | robot, compass, code, globe, book, pencil, chart, calendar, mail, search, wrench, beaker, music, camera, heart, bolt, cube or branch. Default: wrench |
| `enabled` | `false` turns it off for everyone |
| `server` | Required. A service or a program, below |

| `server` of a service | Meaning |
| --- | --- |
| `type` | `http`, or `sse` for an older service |
| `url` | The address of its MCP server. It can be in the private network |
| `headers` | Headers, each with the name of a variable that holds the whole value, such as `Bearer abc`. Leave it out for a service with a sign-in |

| `server` of a program | Meaning |
| --- | --- |
| `type` | `local` |
| `command` | The command, such as `npx` |
| `args` | A list of arguments |
| `env` | Environment variables, each with the name of a variable that holds the value. `PATH`, `HOME`, `HTTP_PROXY` and similar ones cannot be set |
| `hosts` | What it may reach: a list such as `["api.example.com:443"]`, or `any`. Default: nothing. `npx` needs `any`. Private networks are never reachable |
| `image` | Another Docker image. The standard one has Node.js 24 and Python 3 |

A program runs in its own container and keeps nothing after it stops.

To give it to an agent, in `agent.yaml`:

```yaml
connectors: [notes]
permissions:
  "mcp__notes__*": ask
  mcp__notes__search: allow
```

## For agents

- **Add or change one:** only Ritma can, with `change_configuration` on `config.yaml`. To turn it on for an agent, add its id to `connectors` in `agent.yaml`.
- **Tools** are named `mcp__<connector id>__<tool>` and ask by default. See [Permissions](permissions.md).
- **Keys:** write only names of variables, never values. A name is `CONNECTOR_`, the id in capitals with `_` for `-`, `__` and a name, such as `CONNECTOR_MY_NOTES__TOKEN`. The [Inbox](other-features.md#inbox) asks the user for the value.
- **Sign-in:** each agent has its own. It works only with services that let apps register themselves. For others, use a key.
- **If it fails**, its status on the Connectors page says why. It tries again by itself, or at once with **Reconnect**.
