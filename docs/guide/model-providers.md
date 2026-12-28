---
description: Connect Anthropic, OpenAI, a Claude or ChatGPT subscription, Ollama, OpenRouter or any OpenAI-compatible API, and choose models
---

# Model providers

Agents need an AI model. Connect a provider under **General settings > Model providers**, then choose the [default model](#default-model).

| Provider | How to connect it |
| --- | --- |
| Anthropic API | Paste an [API key](https://platform.claude.com/settings/keys) under **Anthropic** |
| Claude subscription | Run `claude setup-token` in a terminal and paste the token under **Anthropic**, in place of an API key. It needs [Claude Code](https://code.claude.com/docs) |
| OpenAI API | Paste an [API key](https://platform.openai.com/api-keys) under **OpenAI** |
| ChatGPT subscription | Click **Use ChatGPT instead** under **OpenAI** and sign in. This replaces the API key. On another device, paste the address you end on in the app |
| Any OpenAI-compatible API | Fill in **Add another provider** with a name, the address, the models and a key if it needs one. For example Ollama, on your machine or in the cloud, or OpenRouter |

For a provider you add yourself, open **Edit models** afterwards to set the context window, prices, and whether a model reads images or can think.

## Default model

Choose it under **General settings > Chats**. Every agent uses it, unless you choose another model in the agent's details, under **Overview**. Without a default model, agents use the model of Ritma.

## Configuration

In [config.yaml](configuration.md#config-yaml), with only the providers you use:

```yaml
default_model: anthropic/claude-opus-5-6
providers:
  anthropic:
    api_key_env: ANTHROPIC_API_KEY
  openai:
    auth: api_key
    api_key_env: OPENAI_API_KEY
  compatible:
    ollama:
      base_url: http://127.0.0.1:11434/v1
      models:
        - id: qwen3.5:4b
          context_window: 32768
          max_tokens: 8192
          images: true
          reasoning: false
          price: { input: 0, output: 0 }
    ollama-cloud:
      base_url: https://ollama.com/v1
      api_key_env: OLLAMA_CLOUD_API_KEY
      models:
        - id: gpt-oss:120b
    openrouter:
      base_url: https://openrouter.ai/api/v1
      api_key_env: OPENROUTER_API_KEY
      models:
        - id: anthropic/claude-opus-5.6
```

| Setting                 | Meaning                                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------ |
| `anthropic.api_key_env` | Variable that holds the API key, or the token of a Claude subscription                     |
| `openai.auth`           | `api_key` with `api_key_env`, or `chatgpt` alone: `openai: { auth: chatgpt }`              |
| `compatible.<name>`     | A provider you add. The name has lowercase letters, digits and dashes, up to 30 characters |
| `base_url`              | Required. The address of its OpenAI-compatible API, often ending in `/v1`                  |
| `api_key_env`           | Variable that holds its key. Leave it out if it needs none                                 |
| `models`                | Required. At least one model, with the settings below                                      |

| Setting of a model | Default | Meaning                                                                           |
| ------------------ | ------- | --------------------------------------------------------------------------------- |
| `id`               |         | Required. Its name at the provider                                                |
| `context_window`   | 32768   | Tokens it can read. Must match the size set at the provider                       |
| `max_tokens`       | 8192    | Tokens it can write in one answer                                                 |
| `images`           | `false` | It can read images. Needed for attached images and the [desktop](computer.md)     |
| `reasoning`        | `false` | It can think before it answers                                                    |
| `price`            | unknown | Dollars per million tokens. Without it, dollar [budgets](budgets.md) do not count |

If a model on the same machine is not found at `127.0.0.1` with Docker on macOS or Windows, use `http://host.docker.internal:<port>`.

## For agents

- **Write a model** as `provider/model`: `anthropic/claude-opus-5-6`, `openai/<model>`, `ollama/qwen3.5:4b` or `openrouter/anthropic/claude-opus-5.6`. A subscription uses the same names as the API.
- **Where a model is set:** `default_model` in `config.yaml`, and for an [agent](agents.md#agent-yaml), a [routine](routines.md) and [quick chats](chats.md#quick-chats). The user can also choose one for a new [thread](threads.md).
- **Add or change a provider:** only Ritma can, with `change_configuration` on `config.yaml`. The user approves it.
- **Keys:** agents can never read or write them. Write only the variable's name in `api_key_env`. The user enters the value in the [Inbox](other-features.md#inbox), which asks for it, or in General settings. If a user pastes a key in the chat, tell them to enter it there instead.
- **A model that is not available** is refused by `create_agent`. In `agent.yaml` it is accepted, but the Inbox shows a problem and the agent cannot answer.
- **Subscriptions** have no price per token, so only the turn limit of the [budget](budgets.md) stops an agent that uses one.
