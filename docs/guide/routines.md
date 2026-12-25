# Routines

A routine starts a thread on a schedule, or when a plugin reports something. `agents/<agent id>/routines.yaml`:

```yaml
morning-news:
  title: Morning news
  schedule: "0 8 * * 1-5" # minute, hour, day of month, month, weekday
  task: Summarize the news.
  enabled: true # false means paused
  report_to_chat: true # optional, posts the result in the agent's main chat
  model: anthropic/claude-haiku-5-5 # optional, otherwise the agent's model
new-mail:
  title: New mail
  on: mail/received # instead of schedule: plugin/event
  task: Read the new mail and tell me what matters.
```

Common schedules, in the timezone from `config.yaml`:

| When                  | `schedule`     |
| --------------------- | -------------- |
| Every day at 08:00    | `0 8 * * *`    |
| Weekdays at 08:30     | `30 8 * * 1-5` |
| Weekends at 10:00     | `0 10 * * 0,6` |
| Every Monday at 09:00 | `0 9 * * 1`    |

In the interface, use **Routines** in the sidebar or in the panel next to a chat, or type `/routine`. You choose days and a time there; other cron patterns are under Custom.

## Reporting to the main chat

With `report_to_chat: true`, or **Post the report in the main chat**, each run ends with its report in the agent's main chat, for example a news digest. The agent does not answer it, so this costs nothing extra. It knows the report when you write there next. Without it, you find the report in the thread.

## Starting on an event

`on` names a plugin and one of the events in its description, for example `mail/received`. The plugin must be on for the agent; the Inbox says so if it is not. In the interface, choose it under **Starts**.

- The thread sees only the task. The agent finds out what is new with the plugin's tools.
- At most one thread of the routine runs and one waits, however many events arrive. The next one starts when the one before has ended, also when that one waits for your answer.
- The plugin may name the agents an event is for. Other agents are not woken.
- Events that arrive while the routine is paused are not made up.

## Changing a routine

- **Pause** keeps the routine but stops it from starting. After you resume, the times it missed are not made up.
- **Run now** starts it once, even when it is paused, and does not change the schedule.
- If the server was off when a routine was due, it runs once when the server returns, however many times it was missed.

Agents use `save_routine` for days and a time, or `propose_settings_change` on `routines.yaml` for everything else, such as `on`. Both ask you first.
