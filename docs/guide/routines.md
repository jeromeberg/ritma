---
description: Start work on a schedule or on an event such as new mail, with the full routines.yaml reference
---

# Routines

A routine starts a [thread](threads.md) by itself: on a schedule, such as a news summary every weekday at 8, or on an event, such as new mail.

- **Create one:** ask the agent, type `/routine <task>`, or click **New routine** under **Routines**.
- **Test it:** click **Run now**.
- **Let it work alone:** [allow](permissions.md) the tools it needs. Otherwise its thread waits for your approval.

## Configuration

Routines are in `agents/<agent id>/routines.yaml`:

```yaml
morning-news:
  title: Morning news
  schedule: "0 8 * * 1-5"
  task: Summarize the news of today in five points.
  report_to_chat: true
new-mail:
  title: New mail
  on: mail/received
  task: Read the new mail and tell me what matters.
  model: anthropic/claude-haiku-5-5
```

The key, such as `morning-news`, is the id: lowercase letters, digits and dashes, up to 30 characters.

| Setting          | Default           | Meaning                                                                    |
| ---------------- | ----------------- | -------------------------------------------------------------------------- |
| `title`          |                   | Required. Up to 100 characters                                             |
| `task`           |                   | Required. What to do. The thread sees only this text                       |
| `schedule`       |                   | Five cron fields in quotes: minute, hour, day of the month, month, weekday |
| `on`             |                   | An event of a plugin, as `plugin/event`. Give either `schedule` or `on`    |
| `enabled`        | `true`            | `false` pauses the routine                                                 |
| `report_to_chat` | `false`           | `true` posts the report of each run in the main chat                       |
| `model`          | the agent's model | Another model for this routine                                             |

Schedules use the `timezone` in [config.yaml](configuration.md#config-yaml).

## Events

| Event           | When                                                 |
| --------------- | ---------------------------------------------------- |
| `mail/received` | New mail arrived that no rule gave to one agent      |
| `mail/assigned` | A rule or another agent gave a message to this agent |

Only [Mail](mail.md) has events now. [Plugins you build](build-plugins.md) can add their own.

## For agents

| Tool | Use it to | Asks the user |
| --- | --- | --- |
| `read_own_file` | Read `routines.yaml`. Do this before a change | no |
| `save_routine` | Create a routine with days and a time, or change or pause one by its `id` | always |
| `propose_settings_change` | Do everything else in `routines.yaml`: `on`, `model`, other schedules, deleting | always |

- `save_routine` takes `title`, `task`, `days` (such as `monday`, every day if left out), `time` (such as `08:00`), `enabled` and `report_to_chat`. With an `id`, give only what changes.
- Write the task so that it works without the chat: name sources, files and the form of the result.
- **Missed times:** a time missed while the app was off runs once when it is back. Times missed while the routine was paused do not.
- **Events:** the agent must use the plugin. The thread is not told what happened, so it has to look with the plugin's tools, for example `list_new_messages`.
- If events arrive while the thread runs or waits for the user, one more thread starts afterwards.
- Ritma changes the routines of other agents with `change_configuration`.
