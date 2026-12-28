---
description: Limits for spending and turns for each agent, and what happens when one is reached
---

# Budgets

Each agent has limits for what it can spend. Set them in the agent's details under **Limits**, where you also see what it spent this month.

When a limit is reached, the work stops and waits in the [Inbox](other-features.md#inbox) until you click **Continue**.

## Configuration

In `agent.yaml`:

```yaml
budget:
  turns_per_run: 50
  cost_per_thread: 2
  cost_per_month: 30
```

| Setting | In the app | Default | When it is reached |
| --- | --- | --- | --- |
| `cost_per_month` | **Dollars per month** | 30 | The agent stops. Raise the limit or wait for the next month, then **Continue** |
| `cost_per_thread` | **Dollars per thread** | 2 | The [thread](threads.md) stops. **Continue** gives it the same amount again |
| `turns_per_run` | **Model turns per run** | 50 | The work stops. **Continue** gives it the same number again |

Ritma starts with 30 turns per run. All [quick chats](chats.md#quick-chats) together can spend $30 a month, which cannot be changed.

## For agents

- A turn is one answer of the model. Each step with a tool needs one.
- An agent can propose a higher limit with `propose_settings_change`, which always asks. Stopped work does not go on by itself afterwards: the user has to click **Continue**.
- Limits are checked between turns, so the last answer can go a little over.
- Models without a known price do not count towards the dollar limits: those of a Claude or ChatGPT subscription, and your own [providers](model-providers.md#configuration) without a `price`. Only the turn limit stops them.
