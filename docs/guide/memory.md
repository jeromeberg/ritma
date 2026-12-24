# Memory

`agents/<agent id>/memory.md` is everything an agent remembers between conversations. It is part of every prompt. There is no other, hidden memory.

- In the interface, open the agent's details, then **Memory**, to add, edit or remove entries.
- `/remember I prefer short answers` adds a line.
- The agent edits its own memory without asking. History shows each change and can undo it.
- The limit is `limits.memory_characters` in `config.yaml`, 8,000 by default. A change over the limit is refused, so the agent has to condense.

Write one fact per line, starting with `- `. Lines starting with `#` are headings.

Never put passwords or keys in memory: it is sent to the model.
