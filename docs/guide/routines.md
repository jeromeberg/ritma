# Routines

A routine starts a thread on a schedule. `agents/<agent id>/routines.yaml`:

```yaml
morning-news:
  title: Morning news
  schedule: "0 8 * * 1-5"      # minute, hour, day of month, month, weekday
  task: Summarize the news.
  enabled: true                # false means paused
  model: anthropic/claude-haiku-5-5   # optional, otherwise the agent's model
```

Common schedules, in the timezone from `config.yaml`:

| When | `schedule` |
|---|---|
| Every day at 08:00 | `0 8 * * *` |
| Weekdays at 08:30 | `30 8 * * 1-5` |
| Weekends at 10:00 | `0 10 * * 0,6` |
| Every Monday at 09:00 | `0 9 * * 1` |

In the interface, use **Routines** in the sidebar or in the panel next to a chat, or type `/routine`. You choose days and a time there; other cron patterns are under Custom.

- **Pause** keeps the routine but stops it from starting. After you resume, the times it missed are not made up.
- **Run now** starts it once, even when it is paused, and does not change the schedule.
- If the server was off when a routine was due, it runs once when the server returns, however many times it was missed.

Agents use `save_routine` for days and a time, or `propose_settings_change` on `routines.yaml` for everything else. Both ask you first.
