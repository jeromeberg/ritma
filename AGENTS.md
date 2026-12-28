# Working on this repository

## Commands

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Check types |
| `npm run lint` | Find mistakes with oxlint |
| `npm run format` | Format every file with Prettier. `npm run format:check` only checks |
| `npm test` | All tests. Needs Docker, `npm run build:image` and `npm run build:plugins`. No keys, no cost. The mail and calendar tests build small images, so the first run needs the network |
| `node --test test/threads.test.ts` | One test file |
| `npm run build` | Build the client into `dist/` and the bundled plugins into `plugins/*/dist/` |
| `npm run build:plugins` | Build only the bundled plugins |
| `npm start` | Run the app on `~/.ritma` |
| `docker compose up --build` | Run the app and build all images in Docker, on `~/.ritma`. Needs `APP_PASSWORD` in `.env` |
| `npm run demo` | Run the app with a scripted model, on `.demo-data` |
| `npm run dev` | Client with live reload; needs the server or demo running |
| `npm run smoke -- anthropic/claude-haiku-5-5` | Optional. One short thread with a real model, using your data directory's keys. Costs money |
| `npm run docs:dev` | Documentation website with live reload. `npm run docs:build` builds it and finds dead links |
| `npm version minor -m "chore: release %s"` | Raise the version shown in General settings, commit and tag it. Only when asked |
| `node spikes/runtime.ts` | Check that Pi recovers after a crash. Run it before upgrading Pi |

## Conventions

- Strict TypeScript that Node can run without a build: no enums, no parameter properties, imports end in `.ts`.
- No comments. Use descriptive names and small functions.
- One feature per file. Shared code moves to a common file only once two features use it.
- The simplest design with the fewest concepts wins. No groundwork for features that do not exist.
- No emojis in files or commits.
- Never commit, push or open pull requests unless asked.

## Rules that protect the design

- Only `src/server/runtime` imports `@earendil-works/*`. A test checks this. Pi versions are pinned exactly.
- Every tool goes through `permissions/decide.ts`. A new tool declares an honest `effect`: `outside` if it can change anything beyond the agent's workspace.
- No tool takes the calling agent's id from the model. Only `delegate` and Ritma's `tools/configuration.ts` take another agent as a target.
- Provider keys, `secrets.env` and the data directory never enter an agent's container.
- What the user types in a browser, a desktop or a terminal never enters a log, an event, an error or a model request. The tests of each check this.
- A computer starts only after `containers/guard.ts` has set the network block. It never gets NET_ADMIN or NET_RAW, a host mount or the Docker socket.
- Workspace files are read and written only inside the agent's container, and are never served in a form that runs in the app's origin.
- A plugin adds a screen and is a folder in the data directory. A connector is only settings in `config.yaml` for an outside MCP server. Both use `src/server/mcp`, and never share an id.
- Only the user installs plugins. A plugin gets keys with its own prefix, its listed hosts and its own data, nothing else. Its page runs in a sandboxed frame and never in the app's origin.
- Agents change configuration only through `tools/selfEdit.ts`, `skills.ts`, `routine.ts` and `configuration.ts`. Everything except an agent's own prompt, memory and skills keeps `alwaysAsks`.
- Content from outside is passed through `markUntrusted`.
- `docs/guide` is one guide for users, on the website, and for agents, through `read_documentation`. Update it when you change a setting, a command or a file format. One page per feature, directly in the folder, with a `description` that tells agents when to read it. Each file format has its complete reference on one page. List a new page in `docs/.vitepress/sidebar.ts`.
- The application name lives in `src/shared/app.ts`.
- A plugin wakes agents only through `threads/wake.ts`, with an event it declared and a routine that waits for it. An event carries no content.
- Plugins in `plugins/` get no special access. Build steps of one plugin go in its `build.ts`, code that several use in `plugins/common`.
- Tests cover isolation, permissions, recovery and budgets. Extend them when you change those.
- Use the interface in a real browser before calling interface work finished.
