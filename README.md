# Ritma

A small self-hosted AI agent system with memory, browser, linux containers, spreadsheets, and much more... It supports Claude, ChatGPT, and local models. Each agent runs in its own container.

### Visit the website: [ritma.jebrg.com](https://ritma.jebrg.com/)

<a href="https://ritma.jebrg.com"><img src="docs/public/trip.gif" width="600px" alt="Trip planning"/></a>


## Features

Read the [full list of features](docs/guide/introduction.md) in the documentation.

- **Agents**: with their own memory, skills, files and tools. Agents complete longer tasks in threads (sub-agents).
- **Board**: view all threads from to do to done, and approvals, in one place.
- **Browser**: agents can use Chromium. You can watch and take control at any time.
- **Own computer**: an isolated Linux system for your agent, with `sudo` and an optional desktop.
- **Routines**: recurring tasks on a schedule, or on event (such as new mail).
- **Shell and files**: agents can run commands and work with files. You can browse the files and open a terminal.
- **Connectors**: link agents to outside services and programs through MCP.
- **Plugins**: Mail, Calendar, Spreadsheets, 3D viewer...

## Built-in plugins

- **Calendar**: iCloud, other CalDAV servers, or calendars kept on your own server.
- **Mail**: iCloud, Gmail and other IMAP/SMTP providers.
- **Spreadsheets**: edit spreadsheets together with your agents. Opens XLSX and CSV files.
- **3D viewer**: view 3D models from the Files tab.

## Installation

Clone this repository and chose an installation method below.

### Docker Compose (recommended)

**Requirements**: Docker.

```sh
# create .env file and fill up APP_PASSWORD
cp .env.example .env

# build and start app
docker compose up --build -d
```

With Docker Desktop "Host networking" must be enabled in settings.

> [!IMPORTANT]
> To access the app on another machine, set `HOST` in `.env` (e.g. `HOST=192.168.1.7`). Do not expose the app publicly to the internet. See [Open it from other devices](docs/guide/server.md#open-it-from-other-devices).

### On your machine

**Requirements**: Node.js 22.19 or newer, Docker and Git.

```sh
# install and build the app
npm install
npm run build
npm run build:image

# start the app
npm start
```

You need to set `APP_PASSWORD` in `~/.ritma/secrets.env` (created at first launch). This is the password you will sign in with.

## Usage

1. Open http://localhost:4310 and sign in.
2. Add an API key under **General settings > Model providers**.
3. Chat with **Ritma**, your main agent. It can set up the app, create agents, routines, and run tasks in threads.
4. Click **New agent** to create more agents, each with its own role and tools.
5. Install plugins on the **Plugins** page, then turn them on in the details of each agent that may use them.

## License

Copyright (C) 2027 Jerome Berg

Ritma is licensed under the [GNU Affero General Public License, version 3 only](LICENSE). Bundled dependencies keep their own licenses.
