---
description: The agent's files and folders, shell and terminal, what its container has and can do, and the file and shell tools
---

# Files and shell

An agent works in its own Linux container with its own files. You can browse the files and open a terminal in the same place. Turn on **Files** and **Shell** in the agent's details under **Tools**.

## Files

The **Files** tab in the side panel shows the agent's files. You can upload, edit, download and delete them. Some open with a [plugin](plugins.md), such as spreadsheets and 3D models.

The editor opens text up to 256 KB, and the preview images up to 20 MB. HTML and SVG are shown as text.

| Folder                           | Holds                      |
| -------------------------------- | -------------------------- |
| `/workspace/chat`                | Files of the main chat     |
| `/workspace/threads/<thread id>` | Files of one thread        |
| `uploads/` in one of these       | Files attached to messages |

## Shell

With **Shell**, the agent runs commands. The **Terminal** tab gives you a terminal in the same container, where your commands need no approval. The agent can see what runs there and the history of commands.

The terminal ends with **End terminal**, or after 12 hours without input.

## Configuration

In `agent.yaml`:

```yaml
tools: [shell, files]
network: true
```

| Setting | Default | Meaning |
| --- | --- | --- |
| `network` | `false` | The container reaches the internet and the local network. `shell` then asks before each command |
| `computer` | `false` | An [own computer](computer.md) in place of this container |

What a container may use is under `limits.container` in [config.yaml](configuration.md#config-yaml).

## For agents

| Tool | Needs | Does |
| --- | --- | --- |
| `list_files` | `files` | Lists a folder, up to 1,000 entries |
| `read_file` | `files` | Reads a text file of up to 200 KB, 1,000 lines at a time. `start_line` and `line_count` choose the part |
| `write_file` | `files` | Creates or replaces a text file, with its folders |
| `edit_file` | `files` | Replaces one exact piece of text, which must occur once |
| `shell` | `shell` | Runs a bash command for up to 2 minutes, or up to 30 with `timeout_seconds: 1800`. Returns the last 50 KB of the output |

- **Paths** are relative to the working directory, which is the folder of the chat or thread, or absolute. Agents can also use the folders of their other threads.
- **Programs:** Node.js 24, Python 3 with pip and venv, Git, curl, ripgrep, jq, unzip and vim.
- **Installing:** without `network`, nothing can be downloaded. With it, packages for Python and Node.js can be installed in `/workspace`. System programs need an [own computer](computer.md).
- Only `/workspace` and `/tmp` can be written, and only `/workspace` is kept.
- `shell` runs without asking, except with `network` or `computer`, see [Permissions](permissions.md).
- To show the user a result, save it as a file and say its name. They find it in the **Files** tab.
- Agents cannot see each other's files or those of the server. To hand over a file, put its text in the task of a thread.
