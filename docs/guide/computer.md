---
description: An own Debian computer for an agent with sudo to install programs, with an optional desktop, snapshots and reset
---

# Own computer

An agent can have its own computer: a Debian container that stays, where it can install programs with `sudo`. A desktop with windows is optional.

## Computer

Turn on **Own computer** in the agent's details under **Tools**, together with **Shell** or **Files**. It replaces the agent's [normal container](files.md) and starts when the agent first uses it.

Manage it in the same place, under **This agent's computer**:

| Button       | Does                                                            |
| ------------ | --------------------------------------------------------------- |
| **Restart**  | Stops everything that runs on it and starts it again            |
| **Snapshot** | Saves the system and its programs. **Restore** brings them back |
| **Reset**    | Starts with a clean system. Snapshots stay                      |
| **Delete**   | Deletes the computer and its snapshots                          |

The agent's files in `/workspace` stay in every case. Turning the switch off keeps the computer until you delete it.

## Desktop

Turn on **Desktop** for a screen of 1280 by 800 pixels with Firefox. It runs Openbox with LXDE tools: a panel with a menu, a file manager and a terminal.

Watch it in the **Desktop** tab of the side panel, and click **Take control** to use it yourself. The agent can read everything on this computer, so sign in to personal accounts in the [Browser](browser.md) instead.

The desktop needs a model that reads images and a container memory of at least 1 GB. It closes after 15 minutes without use.

## Configuration

In `agent.yaml`:

```yaml
tools: [shell, files]
computer: true
desktop: true
```

| Setting    | Default | Meaning                                                         |
| ---------- | ------- | --------------------------------------------------------------- |
| `computer` | `false` | The agent has its own computer. `network` has no effect with it |
| `desktop`  | `false` | The computer has a desktop. Needs `computer: true`              |

Memory, processors and processes follow `limits.container` in [config.yaml](configuration.md#config-yaml). Disk space is not limited. The Inbox warns above 10 GB.

## For agents

An agent can propose a computer for itself with `propose_settings_change`.

| Tool | Does | Default |
| --- | --- | --- |
| `shell` | Runs a command on the computer, see [Files and shell](files.md#for-agents) | ask |
| `desktop_screenshot` | Looks at the desktop, and starts it if needed | allow |
| `desktop_act` | `move`, `click`, `double_click`, `right_click`, `drag`, `scroll`, `type` or `press`. Returns a picture afterwards | ask |

- **Install programs** as a normal user with `sudo`, which needs no password:

  ```sh
  sudo apt-get update && sudo apt-get install -y ffmpeg
  ```

- **Start a program on the desktop** from its menu, or with the shell once the desktop is visible: `setsid -f lxterminal > /dev/null 2>&1`.
- **`desktop_act`** takes positions in pixels as `x` and `y`. `drag` also needs `to_x` and `to_y`, `scroll` a `direction`, and `type` and `press` a `text`, such as `ctrl+s`.
- **Network:** the computer reaches the internet over IPv4, but never the private network or the server.
- **After a restart**, programs and files are kept. Services are not started again, and `/tmp` is empty.
- Only one conversation can use the desktop at a time, and the agent waits while the user has control.
- The file tools work on the computer too.
- Remove what is no longer needed, because disk space is shared with the server.
