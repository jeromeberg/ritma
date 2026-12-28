---
description: What an agent remembers between conversations, the memory.md file, its size limit, and how to change it
---

# Memory

Memory holds the facts an agent knows in every conversation, such as your preferences. There is no other, hidden memory.

Tell the agent to remember something, type `/remember I prefer short answers`, or edit the list in the agent's details under **Memory**.

## Configuration

Memory is the file `agents/<id>/memory.md`, best with one fact per line:

```markdown
# Preferences

- Prefers short answers
- Lives in Paris
```

It can have 8,000 characters. Change this for all agents under **General settings > Time and limits**, or in [config.yaml](configuration.md#config-yaml):

```yaml
limits:
  memory_characters: 8000
```

## For agents

| Tool                        | Does                                                             | Asks the user |
| --------------------------- | ---------------------------------------------------------------- | ------------- |
| `edit_own_prompt_or_memory` | Changes its own `memory.md`. An empty `old_text` adds to the end | no            |
| `read_own_file`             | Reads its own `memory.md`                                        | no            |
| `read_agent_memory`         | Reads the memory of another agent. Only Ritma has it             | always        |

- The whole memory is part of every chat and thread of the agent, so it does not have to be read first.
- Save lasting facts and preferences, not details of one task. Never save keys or passwords.
- A change that goes over the limit is refused. Shorten or merge old facts first.
- Put instructions for one kind of work in a [skill](skills.md), and how the agent should always behave in its `prompt.md`.
- The user can undo a change in **History**.
