# Skills

A skill is a Markdown file with instructions for one kind of work, for example how you want release notes written. The agent always sees the description, and loads the whole skill only when it needs it.

`agents/<agent id>/skills/release-notes.md`:

```markdown
---
description: Write release notes from a list of changes
---

Group the changes by what the reader can now do. Leave out internal changes. One line each, in the present tense.
```

- The file name is the skill's id: lowercase letters, digits and dashes, up to 30 characters.
- Write the description so the agent knows **when** to use the skill. Put it in quotes if it contains a colon followed by a space.
- Without a description, the first line of text is used. Other keys are allowed.
- A file can have up to 40,000 characters.

In the interface, open the agent's details, then **Skills**, or type `/skill`. Agents use `read_skill`, `save_skill` and `delete_skill` for their own skills. Ritma can change the skills of others with your approval.
