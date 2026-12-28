---
description: Start, stop, update and back up the app, environment variables, the password, access from other devices, and what leaves the server
---

# Server

The app runs on your own computer or server. This page is for the person who runs it: agents cannot start, stop or update the app, or change its password.

## Start, stop and update

| Task | Docker Compose | Node.js |
| --- | --- | --- |
| Start | `docker compose up --detach` | `npm start` |
| Stop | `docker compose down` | Ctrl+C |
| Update | `git pull`, then `docker compose up --build --detach` | Stop, `git pull`, `npm install`, `npm run build`, `npm run build:image`, `npm start` |
| Read log | `docker compose logs --follow app` | In the terminal |

- The installed version is at the bottom of **General settings > General**.
- Never run Docker Compose and Node.js at the same time: both use `~/.ritma`.
- To change from Docker Compose to Node.js on Linux, first run `sudo chown -R "$USER" ~/.ritma`.
- Do not run Docker's `prune` commands while the app is stopped. They can delete agents' computers and files.

## Configuration

Set these environment variables in `.env` with Docker Compose, or before `npm start`:

| Variable       | Default     | Sets                                                                     |
| -------------- | ----------- | ------------------------------------------------------------------------ |
| `APP_PASSWORD` |             | The password to sign in, if `secrets.env` has none                       |
| `HOST`         | `127.0.0.1` | The address it listens on                                                |
| `PORT`         | `4310`      | The port                                                                 |
| `DATA_DIR`     | `~/.ritma`  | The [data directory](configuration.md#data-directory). Only with Node.js |

### Password

Change it after `APP_PASSWORD=` in `~/.ritma/secrets.env`. If that line is empty, the one in `.env` counts. A change signs out every device.

There are no user accounts: whoever has the password controls the app. After 5 wrong passwords, nobody can sign in for a minute.

## Open it from other devices

| Way | How |
| --- | --- |
| Home network | Set `HOST` to the server's address in your network, such as `192.168.1.7` |
| From anywhere | Connect your devices with a private network such as [Tailscale](https://tailscale.com) or WireGuard. Set `HOST` to the server's address in it |
| SSH, without `HOST` | Run `ssh -N -L 4310:127.0.0.1:4310 you@server` on your device and open http://localhost:4310 |

The app listens on this one address only, and no longer on `localhost`. With Docker Desktop, `HOST` may not work: use SSH or Node.js there.

## Start with Linux

Docker Compose starts the app again by itself. With Node.js, create `~/.config/systemd/user/ritma.service` with your path and the output of `which node`:

```ini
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
```

To set `HOST` or `PORT`, add a line such as `Environment=HOST=192.168.1.7` under `[Service]`. Read the log with `journalctl --user -u ritma -f`.

## Back up

Your data is in the folder `~/.ritma` and in Docker volumes:

| Volume                              | Holds                                  |
| ----------------------------------- | -------------------------------------- |
| `ritma-<instance>-<agent>`          | An agent's files                       |
| `ritma-<instance>-<agent>_browser`  | Its browser with sign-ins              |
| `ritma-<instance>-plugin_<id>_data` | Data of a plugin, such as spreadsheets |

1. Stop the app.
2. Copy the folder. With Docker on Linux, put `sudo` before it:

   ```sh
   tar -czf ritma-data.tar.gz -C ~ .ritma
   ```

3. List the volumes with `docker volume ls --filter name=ritma-`, and copy each one:

   ```sh
   docker run --rm --user 0 -v <volume>:/data:ro -v "$PWD":/backup ritma-agent tar -cf /backup/<volume>.tar -C /data .
   ```

With Docker Compose, also keep `.env`. The copies contain your keys and sign-ins. They do not contain programs installed on an agent's [own computer](computer.md), or its snapshots.

### Restore or move to another server

1. On a new server, [install](installation.md) the app first. Stop it everywhere.
2. Put the folder back at the same path.
3. Delete old volumes with the same names, then restore each one:

   ```sh
   docker run --rm --user 0 -v <volume>:/data -v "$PWD":/backup:ro ritma-agent tar -xpf /backup/<volume>.tar -C /data
   ```

`<instance>` is made from the path of the folder. If the path is different on the new server, restore each volume under a name with the new code:

```sh
printf %s "$(realpath ~/.ritma)" | shasum -a 256 | cut -c1-10
```

### Delete files for good

The volumes of a removed agent stay. Delete them with `docker volume rm <volume>`. For a plugin, use **Delete data** on the Plugins page.

## What leaves your server

| To                     | What                                                          |
| ---------------------- | ------------------------------------------------------------- |
| Model provider         | Messages, prompt, memory and everything the agent reads       |
| Tavily                 | What agents search for                                        |
| Websites               | Addresses agents open, and what they type there               |
| Plugins and connectors | What agents or you send to them                               |
| 1.1.1.1 and 9.9.9.9    | Names of servers that computers, plugins and programs look up |

## For agents

- No tool manages the server. For an update, a restart, a backup or a new password, give the user the steps from this page.
- Settings of the app that Ritma can change are in [Configuration](configuration.md).
