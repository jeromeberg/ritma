---
description: Connect iCloud, Gmail or another mailbox, let new mail start work, and the mail tools
---

# Mail

Read your e-mail in the app and let agents find, read, sort and answer messages. Mail is a [plugin](plugins.md) that works with iCloud, Gmail and most providers with IMAP and SMTP. Outlook.com is not supported.

1. Install **Mail** under **Plugins**, and turn it on in the agent's details.
2. Open **Mail** and click **Add a mailbox**.
3. Enter your address and an **app password**, not your normal one. The page links to the steps.
4. Choose the agents that may use the mailbox.

To answer a message, open it and click **Ask an agent**. You cannot write mail on this page yourself. Agents cannot read your password.

## Configuration

**Who handles new mail** in the settings of a mailbox holds rules that give messages to one agent, by recipient, sender or subject.

For a provider other than iCloud and Gmail, first add its servers to `hosts` in `~/.ritma/plugins/mail/plugin.yaml` on the server, below the lines that are there. Then choose **Another provider**. Servers in a private network cannot be reached, and an update of the plugin removes your lines.

```yaml
server:
  hosts:
    - imap.example.com:993
    - smtp.example.com:465
```

To let an agent work on new mail, give it a [routine](routines.md) that starts on an event, and rules for the tools it needs:

| Event           | When                                                 |
| --------------- | ---------------------------------------------------- |
| `mail/received` | New mail arrived that no rule gave to one agent      |
| `mail/assigned` | A rule or another agent gave a message to this agent |

```yaml
# routines.yaml
new-mail:
  title: New mail
  on: mail/received
  task: Handle the new mail. Tell me only what matters.
```

```yaml
# agent.yaml
plugins: [mail]
permissions:
  mcp__mail__list_mailboxes: allow
  mcp__mail__list_new_messages: allow
  mcp__mail__list_messages: allow
  mcp__mail__read_message: allow
  mcp__mail__mark_handled: allow
```

Keep `send_message` on `ask`, because anybody can write a message that tries to mislead the agent.

## For agents

Read the skill `mail` first. Names of tools start with `mcp__mail__`, and all ask by default.

| Tool | Does |
| --- | --- |
| `list_mailboxes` | Lists the mailboxes it may use, their folders and the agents that share them |
| `list_new_messages` | Lists new mail that nobody has handled yet: for this agent, or assigned to nobody |
| `mark_handled` | Takes a message off that list, for all agents |
| `assign_message` | Passes a message to another agent that uses the same mailbox |
| `list_messages` | Finds messages, 25 at a time, by `folder`, `search`, `from`, `since` or `unread_only` |
| `read_message` | Reads a message and lists its attachments. It stays unread. `start` gets the next part of a long text |
| `save_attachment` | Saves an attachment of up to 10 MB in the workspace |
| `send_message` | Sends or answers, as plain text with up to one file of 10 MB. `reply_to` links it to the message it answers |

- Attachments need the `files` or `shell` tool.
- No tool moves or deletes mail, or marks it as read.
- If `list_mailboxes` is empty, the user has to choose the agent in the settings of a mailbox.
