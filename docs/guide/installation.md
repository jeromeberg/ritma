---
description: Install the app with Docker Compose or Node.js, set HOST, sign in and take the first steps
---

# Installation

You need Docker and Git. Clone the repository first:

```sh
git clone https://github.com/jeromeberg/ritma.git
cd ritma
```

## With Docker Compose

This is the recommended way.

1. Create the settings file, then set `APP_PASSWORD` in `.env`. You sign in with this password.

   ```sh
   cp .env.example .env
   ```

2. If the app runs on a server, set `HOST` in `.env` to the server's private address:

   ```sh
   HOST=192.168.1.7
   ```

3. With Docker Desktop, turn on **Enable host networking** under **Settings > Resources > Network**.
4. Build and start the app:

   ```sh
   docker compose up --build --detach
   ```

> [!IMPORTANT]
> Without `HOST`, the app only answers on the machine it runs on, at `localhost`. You must set it to open the app from another device.

## With Node.js

You need Node.js 22.19 or newer.

1. Install, build and start the app:

   ```sh
   npm install
   npm run build
   npm run build:image
   npm start
   ```

2. Set `APP_PASSWORD` in `~/.ritma/secrets.env`, which the first start creates.

To open the app from another device, start it with `HOST=192.168.1.7 npm start`.

## First steps

1. Open http://localhost:4310, or `http://<HOST>:4310` if you set `HOST`, and sign in.
2. Connect a model under **General settings > [Model providers](model-providers.md)**.
3. Set your timezone under **General settings > Time and limits**.
4. For web search, add a key under **General settings > [Web search](web.md)**.
5. Write to **Ritma**, for example "Create an agent that helps me with research".
6. Install [plugins](plugins.md) on the **Plugins** page.

To update, back up or change the password later, see [Server](server.md).
