# Running the server

`npm start` runs the app at http://localhost:4310.

| Variable   | Default     | Sets                                       |
| ---------- | ----------- | ------------------------------------------ |
| `DATA_DIR` | `~/.ritma`  | Where configuration, secrets and state are |
| `PORT`     | `4310`      | The port                                   |
| `HOST`     | `127.0.0.1` | The address it listens on                  |

## Run it in Docker

`docker compose up --build --detach` builds all images and runs the app in a container. It needs `APP_PASSWORD` in the file `.env` next to `compose.yaml`. `PORT` and `HOST` can be set there too. An `APP_PASSWORD` in `secrets.env` wins over the one in `.env`.

| Task         | Command                                               |
| ------------ | ----------------------------------------------------- |
| Read the log | `docker compose logs --follow app`                    |
| Update       | `git pull`, then `docker compose up --build --detach` |
| Stop         | `docker compose down`                                 |

- **Data:** the data directory is `~/.ritma`, the same one that `npm start` uses, so both show the same agents, files and plugins. Never run both at the same time: they would stop each other's containers and could damage the chats. On Linux, files that the container creates belong to root. Before you go back to `npm start`, run `sudo chown -R "$USER" ~/.ritma`.
- **Network:** the app uses the network of the host, so that own computers are kept away from all networks the server is on. Docker Desktop needs **Enable host networking** in its settings under **Resources > Network**.
- **Local models:** on macOS and Windows, use `http://host.docker.internal:<port>` for a model that runs on your machine.
- **Security:** the app's container gets the Docker socket, which is as powerful as root on the Docker host. Agents, plugins and connectors never get it.

It starts again after a restart of Docker, so the next section is not needed.

## Keep it running on Linux

Create `~/.config/systemd/user/ritma.service`, with the path to the repository and the output of `which node`:

```ini
[Unit]
Description=ritma

[Service]
WorkingDirectory=/home/you/ritma
ExecStart=/usr/bin/node src/server/main.ts
Restart=on-failure

[Install]
WantedBy=default.target
```

```sh
systemctl --user enable --now ritma
loginctl enable-linger "$USER"
journalctl --user -u ritma -f
```

## Reach it from elsewhere

The server listens only on its own machine and does not encrypt traffic. Do not expose it to the internet.

- **SSH tunnel:** run `ssh -N -L 4310:127.0.0.1:4310 you@server`, then open http://localhost:4310.
- **Private network** such as WireGuard or Tailscale, which also works on a phone: start with `HOST=<the machine's private address> npm start`, or with Docker set `HOST` in `.env` and run `docker compose up --detach`. Then open `http://<that address>:4310`. The private network encrypts the traffic. Never use `HOST=0.0.0.0`.

## Back up

Back up the data directory and the Docker volumes. `docker volume ls --filter name=ritma-` lists them:

| Volume | Holds |
| --- | --- |
| `ritma-<instance>-<agent>` | An agent's files |
| `ritma-<instance>-<agent>_browser` | Its browser profile, including sign-ins |
| `ritma-<instance>-plugin_<id>_data` | What a plugin saved. For spreadsheets, one `.ic` file and one `.xlsx` copy of each |

To copy the spreadsheets out, with the name from the list:

```sh
docker run --rm -v ritma-<instance>-plugin_spreadsheet_data:/data:ro -v "$PWD":/backup ritma-agent tar -cf /backup/spreadsheets.tar -C /data .
```

The instance is computed from the path of the data directory, so another path uses other volumes.

## Stop and clean up

Stopping the app removes its containers and networks and keeps the volumes. An agent's own computer is only stopped: it is the container `ritma-<instance>-<agent>_computer`, with a small `_guard` container beside it. Its snapshots are images named `ritma-snapshot`. Delete them in the interface.

Do not run `docker system prune` or `docker container prune` while the app is stopped: that deletes stopped computers.
