---
description: Tasks in the background, now, tonight or later, their limits, and the tools to start and manage them
---

# Threads

A thread is a task that an agent works on in the background. It keeps longer work out of the chat and ends with a report.

- **Start one:** ask the agent, type `/thread <task>`, or click **New thread** in the side panel. It can start now, tonight or at a time you choose. **Not scheduled** saves it until you start it.
- **Follow it:** open it from the side panel to see its work, write to it or answer its question. Threads are listed as **To do**, **Doing** and **Done**. The [Board](other-features#board.md) shows those of all agents.
- **Continue it:** write to a finished thread.
- **Set how much it thinks:** use the button below the message field, as in a [chat](chats.md#main-chat). It starts with the level of the agent.

## Configuration

In [config.yaml](configuration.md#config-yaml), or under **General settings > General** and **Limits**:

| Setting | Default | Meaning |
| --- | --- | --- |
| `limits.running_threads` | 3 | Threads that run at once, from all agents together. Those that wait for the user do not count. Others wait |
| `night_window` | 01:00 to 07:00 | When threads for `tonight` start, as `{ start: "01:00", end: "07:00" }` |
| `timezone` | `Europe/Paris` | The timezone of all times |

`budget.cost_per_thread` in `agent.yaml` limits what a thread can spend, see [Budgets](budgets.md).

## For agents

| Tool | Where | Does |
| --- | --- | --- |
| `start_thread` | main chat | Starts a thread of its own, with `title`, `task` and `when` |
| `list_threads` | main chat | Lists its threads with id, state and report |
| `change_thread` | main chat | `cancel` a thread, `reschedule` one that has not started, or `answer` the question of one that waits |
| `list_agents` | Ritma's main chat | Lists the other agents, what they are for, and their threads |
| `delegate` | Ritma's main chat | Starts a thread of another agent |
| `finish_thread` | in a thread | Ends it as `succeeded` or `failed`, with a report: what was done, the result and what is still open |

None of them asks the user.

- A thread sees only its task, not the chat. Include everything it needs.
- `when` is `now`, `tonight` or a time such as `2026-01-31T09:00`, in the configured timezone.
- In a thread, plain text is a question to the user, and the thread waits for the answer. Only `finish_thread` ends it.
- The report arrives as a message in the chat that started the thread. With a thread the user started, the report stays in the thread.
- A thread cannot start other threads.
- An agent can change its own threads and those it started for others. Only the user can continue a thread that stopped at a limit.
- Threads go on after a restart of the app. If an action outside the workspace was cut off, the thread asks the user to check it instead of repeating it.
