---
description: Web search and reading web pages, their limits, and how to set up the search key
---

# Web

Agents can search the web and read pages. Turn on **Web search** and **Read web pages** in the agent's details under **Tools**. They are separate: one works without the other.

## Web search

Web search uses [Tavily](https://tavily.com). Create a key there and paste it under **General settings > Web search**.

In [config.yaml](configuration.md#config-yaml), with the key itself in `secrets.env`:

```yaml
web_search:
  backend: tavily
  api_key_env: TAVILY_API_KEY
```

## Read web pages

Agents open an address and get its text. This needs no key and no setup.

## For agents

In `agent.yaml`: `tools: [web_search, web_fetch]`.

| Tool | Does | Default |
| --- | --- | --- |
| `web_search` | Finds pages for a `query`, with title, address and excerpt. 5 results, or up to 10 with `max_results` | allow |
| `web_fetch` | Reads the text of a public page, in parts of 30,000 characters. `start` gets the next part | allow |

- `web_fetch` reads HTML, plain text, JSON and XML of up to 5 MB. It reads no PDF files or images, and runs no JavaScript.
- Addresses in private networks are refused.
- For pages that need a sign-in, clicks or JavaScript, use the [browser](browser.md).
- To download a file, use the [shell](files.md) with `network`.
- Without a search key, `web_search` fails. If `web_search` is missing in `config.yaml`, the agent does not have the tool.
