# Connectors

A connector links agents to something outside this app through MCP: a remote service, or an existing program that runs here in a container. It has no page. To add a screen to the app, use a plugin instead.

The **Connectors** page in the sidebar adds, edits, turns off and removes connectors, and shows the status for each agent. **Connect a service** needs the address of the service's MCP server. **Add a program** needs the command that starts it.

## Who can use a connector

A new connector is off for every agent. Turn it on in the agent's details under **Connectors**, or in `agent.yaml`:

```yaml
connectors: [notes, github]
permissions:
  "mcp__notes__*": allow
```

A tool is named `mcp__<connector>__<tool>`. When that is longer than 64 characters or has other characters than letters, digits, `_` and `-`, it is changed and ends in a short code. Choosing a permission in the agent's details writes the exact name. The tools of a connector ask until you allow them. The "read only" label comes from the connector, so it never changes a permission.

Each agent gets its own connection, with its own sign-in. Turning a connector off on the Connectors page stops it everywhere and keeps each agent's choice. Removing it also removes its permission rules and sign-ins. Its keys stay in `secrets.env`.

## Settings

Connectors are in `config.yaml`:

```yaml
connectors:
  notes:
    name: Notes
    description: Read and write notes
    icon: globe
    server:
      type: http # or sse, for older servers
      url: https://notes.example.com/mcp
      headers: { Authorization: CONNECTOR_NOTES__AUTHORIZATION }
  github:
    name: GitHub
    enabled: false # off for everyone
    server:
      type: local
      command: npx
      args: [-y, some-mcp-server]
      env: { TOKEN: CONNECTOR_GITHUB__TOKEN }
      hosts: any # leave out for no network
```

- **id:** `notes` above. Lowercase letters, digits and single dashes, up to 30 characters. A connector and a plugin cannot have the same id.
- **icon:** robot, compass, code, globe, book, pencil, chart, calendar, mail, search, wrench, beaker, music, camera, heart, bolt, cube, branch.
- **hosts:** a list of `name:port` such as `["api.example.com:443"]`, or `any` for the whole internet. Private and local networks are never reachable. A program started with `npx` downloads itself, so it needs `any`.
- **env, headers:** names of variables in `secrets.env`, never values. The names must begin with `CONNECTOR_`, the id in capitals with `_` for `-`, and `__`. A header variable holds the whole value, for example `Bearer abc`. The Inbox asks for missing values.
- **image:** another Docker image for a program. The standard one has Node.js 24 and Python 3.
- `env` cannot set variables that affect Docker or the system, such as `PATH`, `HOME` or `HTTP_PROXY`.

A program runs as a normal user in a read-only container and can write only to `/tmp`. It keeps nothing after it stops. An agent can propose a change to `config.yaml` when it has the tools for that, and you always approve it first.

## Signing in

Some remote services want you to sign in. Leave out the Authorization header, and the Inbox and the Connectors page have a button for it. A sign-in belongs to one agent, one connector and its address. The service must let apps register themselves. Signing out deletes the sign-in here but does not revoke it there.

## When a connector fails

Its status shows why. It tries again after 5 seconds, then less often, up to every 10 minutes. **Reconnect** tries at once.
