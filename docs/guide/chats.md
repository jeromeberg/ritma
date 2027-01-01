---
description: How the main chat works, with attachments, messages to other agents and clearing, and quick chats without an agent
---

# Chats

Every agent has one main chat that never ends. A quick chat is a short conversation without an agent.

## Main chat

Choose an agent in the sidebar and write. You can keep writing while it works. The panel on the right shows its threads, routines, files and other tools.

- **Stop** ends the current answer.
- **Attach** up to 5 files of 10 MB each.
- **Medium**, or another level, below the message field sets how much the model thinks in this chat. It starts with the level of the agent. More thinking is slower and costs more. The button is missing when the model has only one level.
- **Return** sends the message, and `Shift+Return` starts a new line. On a phone or tablet, Return starts a new line and the button sends. `Cmd+Return` and `Ctrl+Return` always send.
- **`@coder fix the build`** sends a message to the chat of another agent.
- **`/clear`** makes the agent forget the conversation. You can still read it. Long chats cost more, so clear them when you change the subject.
- **Inspect** shows what the model gets, what it does and what it costs.

All commands are in [Shortcuts and commands](shortcuts.md).

## Quick chats

For a question that needs no agent, click **Quick chat** or press `q`. It opens over the page you are on, which stays as it was. Close it with the button, `Esc` or a click outside.

Opening it again returns to your last quick chat. Click **New chat** to ask something else or to find the other recent ones. A quick chat disappears 24 hours after the last message. Its text stays on the server in the folder `state/`.

A quick chat can search the [web](web.md) and read pages. It has no memory, files or other tools. You can set how much it thinks, as in the main chat.

Choose the model under **General settings > Chats**, or in [config.yaml](configuration.md#config-yaml). Without one, it uses the [default model](model-providers.md#default-model).

```yaml
temporary_chats:
  model: anthropic/claude-haiku-5-5
```

## For agents

- Do short tasks in the main chat, and start a [thread](threads.md) for work with many steps.
- Attached files are in `uploads/` of the working directory for agents with the `shell` or `files` tool. Agents without them get only images, and text files up to 100 KB, inside the message.
- Images need a model that reads images.
- A message sent with `@` arrives as a normal message from the user, without the conversation it was written in.
- After `/clear`, memory, files, skills, routines and threads are still there. Save what must last in [memory](memory.md).
- No tool reads quick chats or the chats of other agents.
