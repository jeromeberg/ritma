---
description: Reusable instructions for one kind of work, the skill file format, and the tools to read and save skills
---

# Skills

A skill holds instructions for one kind of work, such as how you want release notes written. You explain it once, and the agent reads it when it needs it.

Ask the agent to save one, type `/skill release-notes`, or click **New skill** in the agent's details under **Skills**. [Plugins](plugins.md) can bring skills too.

## Configuration

A skill is the file `agents/<agent id>/skills/<skill id>.md`:

```markdown
---
description: Use when asked to write release notes from a list of changes
---

Group the changes by what the reader can now do. Leave out internal changes. One line each, in the present tense.
```

| Part          | Rules                                                                                            |
| ------------- | ------------------------------------------------------------------------------------------------ |
| Skill id      | Lowercase letters, digits and dashes, up to 30 characters                                        |
| `description` | When to use the skill, up to 500 characters. Quote it if it contains a colon followed by a space |
| Instructions  | Markdown. The whole file can have up to 40,000 characters                                        |

## For agents

| Tool           | Does                                                      | Asks the user |
| -------------- | --------------------------------------------------------- | ------------- |
| `read_skill`   | Reads the instructions of a skill, also one from a plugin | no            |
| `save_skill`   | Creates a skill or replaces it completely. Read it first  | no            |
| `delete_skill` | Deletes one of its skills                                 | no            |

- The agent always sees the id and description of its skills, but not the instructions. Read the skill before work that it covers.
- Write the description so that it says **when** to use the skill, not only what it is about.
- A skill belongs to one agent. Ritma changes the skills of others with `change_configuration` and `delete_agent_skill`, which always ask.
- The user can undo changes in **History**.
