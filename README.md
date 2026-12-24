# Ritma

A small personal AI agent system (harness) with a lot of features to run on your own server or computer.

## Features 

- **Permanent agents**: each has its own chat, prompt, memory, skills, files, tools and budget.
- **Threads (sub-agents)**: agents can delegate tasks, longer work runs in the background, can be postponed.
- **Routines**: repeated tasks on a schedule, or when a plugin reports something
- **Isolation**: each agent works in its own docker container, with its own files.
- **Inbox**: all approvals, questions and problems that require your attention in one place.
- **Plugins**
- **Browser**: Chromium
- **Shell and files**
- **Permission system**
- **Own computer**: Debian container, with sudo and optional desktop (Openbox with LXDE tools)
- **Connectors / MCP**
- **Text-based configuration**: edit history, agents can improve their own prompt, memory and skills.
- Works with OpenAI, Anthropic and any OpenAI-compatible API.

## Instructions

### Requirements

- Node.js 22.19 or newer
- Docker
- Git

### Setup

```sh
npm install
npm run build
npm run build:image
```

### Use

1. Run `npm start`. The first start creates `~/.ritma`.
2. Set `APP_PASSWORD` in `~/.ritma/secrets.env`.
3. Open http://localhost:4310, sign in, and add your API key under **General settings**.
