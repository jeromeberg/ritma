# Chats, threads and the Inbox

Each agent has one permanent main chat. Longer work happens in **threads**, which have their own context, so the chat stays free. A thread is to do, doing or done, and ends with a short report to whoever started it.

- Start one with **New thread** in the side panel or with `/thread <task>`, or let the agent do it.
- A thread can start now, tonight (in the night window) or at a time you choose. Until it starts, you can move it.
- Open a thread to read everything, write to steer it, or cancel it.
- Ritma can start threads for other agents.

## Quick chats

**Quick chat**, the first item in the left sidebar, or `q`, opens an empty chat to ask something without choosing an agent. Each one is new and starts with your first message. The page also lists your recent quick chats, so you can go back to one.

- It can search the web, if a search key is set, and read web pages. It has no files, memory, skills or other tools, and starts no threads.
- It takes images and text files, like an agent without `shell` or `files`.
- It disappears 24 hours after the last message, but never in the middle of an answer. Then you can no longer open it.
- It is not found by the search and its messages cannot be bookmarked. Nothing from it reaches your agents.
- If an answer fails, you see it in the chat, not in the Inbox.
- All quick chats together can spend $30 a month.

Disappearing is not deleting: the text stays in the database file `state/pi.sqlite` in the data directory, and in its backups. What you write is sent to the model provider as in any other chat.

Choose the model in **General settings** under **Temporary chats**. Without a choice, it is Ritma's model.

## Inbox

Everything that waits for you, from all agents:

- calls that need your approval
- questions from threads, which you can answer there
- threads that stopped at a limit or an error
- missing keys and connectors that need you to sign in
- plugins that an agent built, for you to review
- problems in the configuration

An approval covers exactly one call with the arguments shown. For a change to a file you see the lines as they will be. If the file changes before you answer, the approval no longer applies and the agent has to ask again.

**Always allow** also adds the rule `<tool>: allow` to the agent's permissions, so later calls of that tool do not ask. Tools that always ask do not offer it.

## Commands

Type `/` in a chat:

| Command | Does |
| --- | --- |
| `/thread <task>` | Starts a thread |
| `/routine <task>` | Creates a routine |
| `/agent <name>` | Creates an agent |
| `/remember <fact>` | Adds a line to the agent's memory |
| `/skill <name>` | Creates a skill, or opens it if it exists |
| `/clear` | The agent forgets this conversation; you can still read it. Memory, files and threads stay |
| `/stop` | In a chat, stops the current answer. In a thread, cancels it |
| `/inbox`, `/routines`, `/plugins`, `/connectors`, `/bookmarks`, `/details`, `/settings` | Open that page |

In a quick chat, only `/agent`, `/stop` and the commands that open a page exist, without `/details`.

To send a message that starts with `/`, put a space first. Commands do not take files.

## Search

**Search** in the left sidebar, or Cmd+K (Ctrl+K), finds agents, threads by title and messages. Move with the arrow keys and press Enter to open a result. A message opens at its place in the conversation.

All words have to match, and the last one can be unfinished. Case and accents make no difference. Messages need at least 2 characters, and the newest come first.

Search covers what you and the agents wrote, also in finished threads and above a cleared mark. The report of a thread is found in the thread itself. Search does not cover quick chats, thinking, other tool calls and their results, or attachments. An answer can be found once the agent has finished it.

## Writing to another agent

Start a message with `@` and an agent's id, such as `@coder fix the build`, to send it to that agent's main chat without leaving yours. Typing `@` lists the other agents. The other agent sees only the message and its attachments, not the conversation you are in, and answers in its own chat.

`@` works only at the start. To send a message that starts with `@`, put a space first.

## Attachments

Attach up to 5 files per message, 10 MB each, with the button, by pasting or by dropping them. Agents with `shell` or `files` find them in `uploads/` in the working directory. Other agents take images, if the model reads them, and text files up to 100 KB.

## The side panel

The panel on the right shows the agent's threads, routines, files, live views and plugins. Drag its left edge to change its width, or select the edge and use the arrow keys. Double-click it to go back to the normal width.

## The browser

With the `browser` tool, an agent has its own Chromium with its own cookies. Watch it in the side panel. **Take control** pauses the agent and sends your mouse and keyboard to the page, for example to sign in. What you type is never logged and is hidden from the agent, but a site can show it again in another form.

## Files

For agents with the `shell` or `files` tool, the Files tab shows the workspace. It starts in the folder of the open thread, or in `chat`. You can go up to `/workspace`, edit text, view images, download, upload and delete. An upload never replaces a file: a second `notes.txt` becomes `notes-1.txt`. HTML and SVG are shown as text, because files made by an agent must not run in the app.

Text files open in an editor with syntax colors. Save with the button, or with Ctrl+S (Cmd+S on a Mac) while you type. Markdown files open as a preview: switch between Code and Preview, which also shows what you have not saved yet. Files over 256 KB are shown in part and cannot be edited here.

If an agent changes the open file, the new text appears by itself, unless you have unsaved changes: those stay. Saving is then refused, so that the agent's work is not lost. Copy what you want to keep, press Reload and add it again.

## The terminal

For agents with the `shell` tool, the Terminal tab opens a shell where the agent works: its container, or its own computer. It has the same limits as the agent. Your commands need no approval, and the agent has no tool to use this terminal or read its output.

It stays open while you move around or reload the page. It ends when you end it, when the container stops or after 12 hours without input, and then everything started in it stops too.

Nothing you type is logged. But the agent works on the same machine and can see running programs, files and the shell history, so do not type secrets there. Copy with Ctrl+Shift+C and paste with Ctrl+Shift+V, or with Cmd on a Mac. On a phone, buttons send Esc, Tab, Ctrl and the arrow keys.
