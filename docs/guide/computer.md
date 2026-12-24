# An agent's own computer

Without it, the `shell` and `files` tools run in a locked container that is made new each time the app starts. With `computer: true`, they run on a machine that stays: a Debian system where the agent can install programs with `sudo apt-get update && sudo apt-get install`. Files in `/workspace` are the same in both, so they carry over when you switch.

```yaml
computer: true
desktop: true # optional, needs computer
```

Switch both on or off in the agent's details under **Tools**. An agent that asks for it always needs your approval.

## What it can and cannot do

- The agent is a normal user with `sudo` and can change the whole system. A mistake there affects only its own computer.
- The internet works over IPv4. Your private network and the server are blocked, and `sudo` cannot undo that. If the block cannot be set up, the computer does not start. Names are looked up at 1.1.1.1 and 9.9.9.9.
- With internet, `shell` asks before each command. The interface offers the rule `shell: allow`. Its risk: a misled agent could then send its files to anyone without asking you.
- Memory, processors and processes are limited by `limits.container` in `config.yaml`. **Disk space is not limited.** A computer that fills the disk affects the whole server. The Inbox warns above 10 GB.
- Services do not start again by themselves after a restart. Neither do programs that were running. `/tmp` is emptied.
- The Browser tool stays in its own container.

## Looking after it

Under **Tools**, in **This agent's computer**:

| Action   | Installed programs and system | `/workspace`      | Snapshots |
| -------- | ----------------------------- | ----------------- | --------- |
| Restart  | kept, running programs stop   | kept              | kept      |
| Snapshot | copied                        | not included      | one more  |
| Restore  | replaced by the snapshot      | kept as it is now | kept      |
| Reset    | lost                          | kept              | kept      |
| Delete   | lost                          | kept              | lost      |

It survives restarts of the app and of the server. Switching it off stops it and keeps it until you delete it. If you remove an agent, delete its computer first.

## The desktop

`desktop: true` adds a visible desktop with a panel, a terminal, a file manager and Firefox. It starts when you or the agent first use it and stops after 15 minutes without use. The computer goes on.

- It needs about 1 GB of memory in `limits.container`, and a model that can read images.
- The agent looks with `desktop_screenshot` and acts with `desktop_act`, which asks each time unless a rule allows it.
- **Take control** in the Desktop tab makes the agent wait. An action that waited is not carried out; the agent sees the desktop as you left it and decides again.
- What you type is never logged or sent to a model by the app. But the agent controls this machine and can read what is on it. **Do not sign in to personal accounts here.** Use the Browser tool for that.
