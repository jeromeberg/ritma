# General configuration

`config.yaml` in the data directory (`~/.ritma` by default) applies to all agents. **General settings** in the interface edits the same file. Its **Text config** switch shows the file itself instead of the forms. The details of an agent have the same switch for the agent's files.

```yaml
timezone: Europe/Paris
night_window: { start: "01:00", end: "07:00" } # when threads postponed to tonight start

providers:
  anthropic:
    api_key_env: ANTHROPIC_API_KEY
  openai:
    auth: api_key # or: auth: chatgpt, without api_key_env
    api_key_env: OPENAI_API_KEY
  compatible: # any OpenAI-compatible service
    ollama:
      base_url: http://127.0.0.1:11434/v1
      models:
        - id: qwen3.5:4b
          context_window: 32768
          max_tokens: 8192
          images: true # the model can read images
          reasoning: false
          price: { input: 0, output: 0 } # dollars per million tokens, leave out if unknown

web_search:
  backend: tavily
  api_key_env: TAVILY_API_KEY

connectors: {} # links to outside services and programs, see connectors
disabled_plugins: [] # installed plugins that are turned off, see plugins

temporary_chats:
  model: anthropic/claude-haiku-5-5 # for quick chats, leave out to use Ritma's model

limits:
  running_threads: 3
  memory_characters: 8000
  container: { memory: 2g, cpus: 2, processes: 512 }
```

A change of the model for temporary chats applies to the next message, also in open chats. If the model is not available, only quick chats stop working, and the Inbox says so.

A model is written as `provider/model`, for example `ollama/qwen3.5:4b`.

## Claude subscription

The Anthropic key can be an API key or a token for your Claude subscription. To use the subscription:

1. Run `claude setup-token` in a terminal and approve it in the browser. This needs Claude Code and a paid Claude plan. The token lasts one year.
2. Paste the token, which starts with `sk-ant-oat`, as the Anthropic key in **General settings**.

The configuration stays the same: the token is saved in `secrets.env` under the name in `api_key_env`.

- The cost shows as unknown, so dollar limits cannot act on it. The turn limit still applies.
- Anthropic decides whether this use counts against your plan or is billed as extra usage. Check the usage page of your Claude account.
- Pi identifies these requests as Claude Code. Anthropic's terms reserve subscription sign-in for its own applications, so it may block this use without notice. An API key has no such restriction.

## How changes apply

- A saved file applies within a second or two, without a restart.
- An invalid file changes nothing: the last valid version keeps running and the Inbox shows the error.
- Valid changes are committed to a Git repository in the data directory.

## Keys

Keys are in `secrets.env`, next to `config.yaml`. The configuration only contains names of variables. You enter keys in the interface; they are never shown again, and agents never see them. `APP_PASSWORD` in the same file is the password for signing in. If it is empty, the environment variable `APP_PASSWORD` is used.
