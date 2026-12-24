# Running the server

`npm start` runs the app at http://localhost:4310.

| Variable   | Default     | Sets                                       |
| ---------- | ----------- | ------------------------------------------ |
| `DATA_DIR` | `~/.ritma`  | Where configuration, secrets and state are |
| `PORT`     | `4310`      | The port                                   |
| `HOST`     | `127.0.0.1` | The address it listens on                  |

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
- **Private network** such as WireGuard or Tailscale, which also works on a phone: start with `HOST=<the machine's private address> npm start`, then open `http://<that address>:4310`. The private network encrypts the traffic. Never use `HOST=0.0.0.0`.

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
