---
description: Connect iCloud or CalDAV calendars or keep your own, set access for agents, and the calendar tools
---

# Calendar

See and change your calendars together with agents. Calendar is a [plugin](plugins.md) that works with iCloud, other CalDAV servers, and calendars kept only on your server. Google Calendar is not supported.

1. Install **Calendar** under **Plugins**, and turn it on in the agent's details.
2. Open **Calendar**. Click **New calendar**, or connect iCloud or another account. iCloud needs an app-specific password. The page links to the steps.
3. In the **Settings** of each calendar, choose what each agent may do.

Agents cannot read your password.

## Configuration

| Access in the settings of a calendar | The agent can                  |
| ------------------------------------ | ------------------------------ |
| **No access**                        | Not see the calendar           |
| **Can view**                         | Read its events                |
| **Can view and change**              | Create, change and delete them |

Calendars of an account start with no access. A new calendar on your server starts with full access for the agents that use the plugin at that moment.

In `agent.yaml`, for example to look without asking:

```yaml
plugins: [calendar]
permissions:
  mcp__calendar__list_calendars: allow
  mcp__calendar__list_events: allow
```

CalDAV servers need an address with `https://` and cannot be in a private network.

## For agents

Read the skill `calendar` first. Names of tools start with `mcp__calendar__`, and all ask by default.

| Tool | Does |
| --- | --- |
| `list_calendars` | Lists the calendars it may use, what it may change, the time zone and the current time |
| `list_events` | Lists events between `from` and `to`, up to 400 days. Default: the next 7 days. `calendar` and `search` narrow it down |
| `create_event` | Adds an event with `title`, `start`, `end`, `location`, `notes` and `repeat`. Without an end, it takes one hour |
| `change_event` | Changes only what is given. A new `start` keeps the length |
| `delete_event` | Deletes an event. This cannot be undone |

- Times are local, such as `2026-01-31T14:30`. A date alone makes an event for the whole day.
- For a repeating event, `apply_to` is `this` for one date or `all` for every date.
- Events with guests can be changed only in the user's own calendar app.
- Calendar has no events for routines. Use a [routine](routines.md) with a schedule.
- If `list_calendars` is empty, the user has to give access in the settings of a calendar.
