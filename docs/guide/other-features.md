---
description: Parts of the app for the user only, the Board, the Inbox, search and bookmarks
---

# Other features

These features are for you. Agents have no tools for them, but what they need from you arrives in the Inbox.

## Board

The Board shows the [threads](threads.md) of all agents as cards. Open it in the sidebar, press `k` or type `/board`. It is for you.

| Column | Threads |
| --- | --- |
| Needs you | Waiting for an approval, an answer, a raised limit or a check after an error |
| To do | Not started, the next to start first. Those without a time are last |
| Doing | Running now |
| Done | Finished, the newest first |

- **Open a thread:** click its card. Answer, approve or continue there.
- **Add one:** click **New thread**, choose the agent and when it starts. **Not scheduled** keeps it in **To do** until you run it or give it a time.
- **Manage one:** use the buttons on its card to run it now, move it to another time or cancel it.
- **Filter by agent:** choose the agents to show in the list at the top. **Only** shows one agent.
- **Filter routines:** turn off **Show routines** to hide threads that a [routine](routines.md) started. A card that needs you stays visible.

The Board remembers the filters in this browser. Chats are not on it: what else waits for you is in the [Inbox](other-features.md#inbox). 

**Done** keeps the last 200 threads, and the last 200 from routines. [Search](other-features.md#search) finds older ones.


## Inbox

The Inbox shows everything that waits for you, from all agents. Open it in the sidebar or press `a`. Requests from agents and server errors show when they arrived.

| Item | What to do |
| --- | --- |
| Approval | Allow or deny the call, see [Permissions](permissions.md) |
| Question of a thread | Answer it |
| Limit reached | **Continue**. At the monthly limit, raise it first, see [Budgets](budgets.md) |
| Stopped by an error | Correct the cause, then **Try again** |
| Interrupted | Check whether the last step happened, then tell the agent how to go on |
| Missing key | Paste it. Agents never see it |
| Sign-in | Sign in to the [connector](connectors.md) or to ChatGPT |
| Plugin draft | Try it, then install or discard it, see [Plugins](plugins.md) |
| Problem | Correct it. A settings file with a mistake is not used until then, and its last valid version stays |

If the lines a change would replace are different by the time you allow it, the agent has to ask again.

## Search

Press `Cmd+K` or `Ctrl+K`, or click **Search** in the sidebar.

| It finds | It does not find |
| --- | --- |
| Agents, by name | Quick chats |
| Threads, by title | Files and attachments |
| Messages in chats and threads, including reports and those before a `/clear` | Thinking, tool calls and their results |

## Bookmarks

Click the bookmark icon on a message to save it. Find it again under **Bookmarks** in the sidebar, or press `b`.
