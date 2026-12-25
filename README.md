# Ritma

A small personal AI agent system (harness) with a lot of features to run on your own server or computer.

## Features

- **Permanent agents**: each has its own chat, prompt, memory, skills, files, tools and budget.
- **Threads (sub-agents)**: agents can delegate tasks, longer work runs in the background, can be postponed.
- **Routines**: repeated tasks on a schedule, or when a plugin reports something
- **Isolation**: each agent works in its own docker container, with its own files.
- **Inbox**: all approvals, questions and problems that require your attention in one place.
- **Plugins**: Spreadsheets, Calendar (iCloud, CalDAV), Mail (iCloud, Gmail, any)
- **Browser**: Chromium
- **Shell and files**
- **Permission system**
- **Own computer**: Debian container, with sudo and optional desktop (Openbox with LXDE tools)
- **Connectors / MCP**
- **Text-based configuration**: edit history, agents can improve their own prompt, memory and skills.
- Works with OpenAI, Anthropic and any OpenAI-compatible API (Ollama...).

## Instructions

### Docker Compose

Requirement: Docker. With Docker Desktop, turn on **Enable host networking** under **Resources > Network**.

To run the app in Docker:

```sh
# Copy the example
cp .env.example .env
# then set APP_PASSWORD and, if needed, HOST in .env

# Build images and start containers
docker compose up --build -d
```

Open http://localhost:4310, or the address you set as `HOST`, sign in, and add your API key under **General settings**.

The configuration, keys and chats are kept in `~/.ritma`. Do not run `npm start` at the same time, because it uses the same folder.

If `APP_PASSWORD` is set in `~/.ritma/secrets.env`, it overrides the one set in `.env`.

Agents files and plugin data are stored in Docker volumes.

### On your machine

**Requirements:**

- Node.js 22.19 or newer
- Docker
- Git

```sh
npm install
npm run build
npm run build:image
```

1. Run `npm start`. The first start creates `~/.ritma`.
2. Set `APP_PASSWORD` in `~/.ritma/secrets.env`.
3. Open http://localhost:4310, sign in, and add your API key under **General settings**.
