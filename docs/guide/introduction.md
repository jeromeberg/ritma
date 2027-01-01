---
description: What Ritma is, and all its features with the page that explains each one
---

# Introduction

Ritma is a small personal AI agent system that runs on your own computer or server, with memory, browser, linux containers, spreadsheets, and much more... It supports Claude, ChatGPT, and local models. Each agent runs in its own container.

**Ritma** is your main agent, it can create new agents, delegate work to other agents and manage everything.

<img src="../public/board-dark.png" alt="Dashboard" width="600px"/>

## Features

### Agents

- **[Permanent agents](agents.md)**: each agent has its own chat, prompt, memory, skills, files and tools.
- **[Threads](threads.md)**: tasks that run in the background, now or later.
- **[Routines](routines.md)**: recurring tasks, on a schedule or on an event such as new mail.
- **[Memory](memory.md)**: facts and preferences that an agent always knows.
- **[Skills](skills.md)**: reusable instructions for one kind of work.

### Tools

- **[Files and shell](files.md)**: agents run commands and work with files. You can browse the files and open a terminal.
- **[Web](web.md)**: web search and reading of web pages.
- **[Browser](browser.md)**: agents use Chromium. You can watch and take control at any time.
- **[Own computer](computer.md)**: an isolated Debian system for an agent, with `sudo` and an optional desktop.

### Control

- **[Permissions](permissions.md)**: allow, ask or deny, for each tool and each agent.
- **[Budgets](budgets.md)**: spending limits for each agent.
- **[Board](other-features.md#board)**: a dashboard view for all threads, sorted by what needs you, to do, doing and done.
- **[Inbox](other-features.md#inbox)**: approvals and questions from all agents in one place.
- **Isolation**: each agent works in its own Docker container.

### Interface

- **[Chats](chats.md)**, and **[quick chats](chats.md#quick-chats)** for a question that needs no agent.
- **[Search](other-features.md#search)** and **[bookmarks](other-features.md#bookmarks)**.
- **[Commands and keyboard shortcuts](shortcuts.md)**.
- **Text editor** with syntax highlighting and Markdown preview.

### Customization

- **[Plugins](plugins.md)**: add screens to the app and tools for agents. [Mail](mail.md), [Calendar](calendar.md), [Spreadsheets](spreadsheets.md) and a [3D viewer](3d-viewer.md) are included, and agents can [build new ones](build-plugins.md).
- **[Connectors](connectors.md)**: link agents to outside services and programs through MCP.
- **[Model providers](model-providers.md)**: Anthropic, OpenAI, your Claude or ChatGPT subscription, or any OpenAI-compatible service.
- **[Text configuration](configuration.md)**: plain files with a history of changes. Agents can improve their own prompt, memory and skills.
