# Mail

Work on your e-mail together with your agents. Open a message, press **Ask an agent**, and the agent reads it, answers it or does what it asks for.

Compatible with **iCloud**, **Gmail** and other providers that support **IMAP** and **SMTP**. Outlook.com is not supported.

## Set it up

- **iCloud and Gmail** need an app password, not your normal one. The page links to the steps.
- **Another provider** needs its servers under `hosts` in `plugin.yaml`, for example `imap.example.com:993` and `smtp.example.com:465`.
- In the settings of a mailbox, choose which agents may use it. Rules can give some mail to one agent.

To let new mail wake an agent, give the agent a routine that starts **When Mail reports: received**, or **assigned** for mail that a rule gave to it.

## Good to know

- An agent asks you before it sends a message, unless you allowed `mcp__mail__send_message` in its permissions. Keep it that way: anybody can write to you and try to talk an agent into something.
- Passwords are stored unencrypted on your server, and agents cannot read them.
- Messages are shown as text. Pictures and tracking from the internet are never loaded.
