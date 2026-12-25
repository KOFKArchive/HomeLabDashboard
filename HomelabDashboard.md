# Homelab Dashboard — Handover

**Written for:** the developer who will build this in their git repo.
**Status:** planning complete, no code written yet.

---

## 1. Goal

Replace the repeated "SSH in, run commands, edit files" routine on the home server with a GUI that lives inside VS Code.

The dashboard should let the owner:

1. See and control Docker containers (start, stop, restart, logs, compose up).
2. Start, stop, restart and inspect the GitHub Actions self-hosted runner.
3. View and edit `.env` files for each compose project, safely.

## 2. Chosen approach

A **VS Code extension** with a single webview panel (a "dashboard" tab).

Why this approach:

- The owner already connects to the server with **VS Code Remote-SSH**.
- Extensions installed on the remote side run **on the server itself**. The extension can call `docker`, `systemctl` and read/write files directly. **No SSH code is needed.**
- The GUI is a normal webview inside VS Code, so no ports are opened and no separate login is needed.

Rejected alternative: a web dashboard served from the server. It would need its own auth and an open port, which adds risk for little benefit.

## 3. Server facts (verified on the server, `kofkhomeserver`)

- Login user: `kofk_root`. The user can run `docker` without sudo.
- VS Code Server is installed at `~/.vscode-server` (Remote-SSH is in use).
- Docker containers are grouped into compose projects. Compose files live under:
  - `/home/kofk_root/apps/<project>/docker-compose.yml` (most projects)
  - `/home/kofk_root/opt/nginx-proxy-manager/docker-compose.yml`
- Compose projects detected (`docker compose ls`):
  `essenceofdipsapi`, `essenceofdipsweb`, `fdcukweb`, `floorplanvisualiserweb`, `garage`, `immich`, `jamapi`, `jamweb`, `kofkarchive-db`, `kofkarchiveapi`, `kofkarchiveweb`, `navidrome`, `nginx-proxy-manager`, `osufriendsapi`, `osufriendsweb`, `photo-gallery`, `redis`, `typemasterapi`, `typemasterweb`.
- Containers **not** in a compose project (shown as standalone): `discord-dj-bot-container`. Support these as "standalone" entries (start/stop/restart/logs only).
- Immich has 4 containers under one project. Postgres/Redis for it are named `immich_postgres` and `immich_redis`.

### GitHub Actions runner — UNRESOLVED

- The owner says the runner is at `/opt/actions-runner` and is started by running `./run.sh` by hand.
- **On the server, `/opt/actions-runner` does not exist** for this user. Check on the machine where it actually runs before writing any code for it. It may be on another host, or in a different path.
- The owner was advised to turn it into a **service** (systemd). Recommended: install it with the runner's own script, `sudo ./svc.sh install kofk_root` then `sudo ./svc.sh start`. This creates a unit named `actions.runner.<org-or-user>.<runner-name>.service`.
- Once it is a service, the dashboard controls it with `systemctl`. Until then, the dashboard can only show the process status (`pgrep -f Runner.Listener`).

## 4. Features and requirements

### 4.1 Containers panel
- List compose projects, with their containers nested under each project.
- Show: name, image, state, health, published ports, uptime.
- Per container: start, stop, restart, view logs (last N lines, optional follow).
- Per project: `docker compose up -d`, `docker compose down` (confirm first), `pull` and recreate.
- Auto-refresh every ~5 seconds, and manual refresh.
- Use `docker ps --format json` / `docker compose ls --format json` and parse the output. Do not parse the human-readable tables.

### 4.2 Runner panel
- Show: service state, enabled state, last start time, last 50 log lines.
- Buttons: start, stop, restart. Stop and restart ask for confirmation, because a running job will be cut off.
- Use `systemctl` against the runner's unit name. The unit name must be a setting, not hard-coded.
- Read logs with `journalctl -u <unit> -n 50 --no-pager`.

### 4.3 Env files panel
- Discover `.env` files next to each compose file (same folder as `docker-compose.yml`). The list is configurable, so extra paths can be added.
- Two editing modes:
  - **Form:** one row per `KEY=VALUE`. Values that look secret (names containing `PASS`, `SECRET`, `TOKEN`, `KEY`) are masked by default with a reveal toggle.
  - **Raw:** plain text editor for comments and unusual lines.
- Before every save:
  1. Write a timestamped backup next to the file, e.g. `.env.20261225-153000.bak`.
  2. Validate: no empty keys, no duplicate keys (warn, don't block).
  3. Write atomically (write to temp file, then rename).
- After a save, show a clear notice: **containers must be recreated to pick up changes** (`docker compose up -d` for that project). Offer that as a one-click action.
- Never display the full file in logs or error messages.

### 4.4 General
- Destructive actions (stop, down, restart runner) always confirm.
- Every action shows its result (success, or the stderr) in a visible activity log.
- No command should run through a shell string built from user input. Pass arguments as an array (`child_process.execFile` / `spawn` without `shell: true`).
- Only allow actions on containers and projects that the dashboard has discovered. Do not accept arbitrary names.

## 5. Suggested architecture

```
homelab-dashboard/
├── package.json            # VS Code extension manifest
├── tsconfig.json
├── src/
│   ├── extension.ts        # activate(): registers the "Open Dashboard" command
│   ├── panel.ts            # creates/reuses the webview, message routing
│   ├── services/
│   │   ├── docker.ts       # docker ps / compose ls / start / stop / logs (JSON output)
│   │   ├── runner.ts       # systemctl + journalctl wrapper for the runner unit
│   │   └── envFiles.ts     # discover, read, parse, backup, atomic write
│   ├── shell.ts            # the ONLY place that runs child processes (execFile, timeouts)
│   └── webview/
│       ├── index.html
│       ├── main.ts         # UI logic, talks to extension via postMessage
│       └── styles.css
├── test/                   # unit tests for envFiles parsing and docker JSON parsing
└── README.md
```

Key rules:
- The **webview never runs commands**. It only sends messages like `{ type: "startContainer", name }`. The extension checks the name against the discovered list, then acts.
- `shell.ts` is the single choke point for process execution. Add a timeout (e.g. 30 s) to every call.
- Parsing (`.env`, docker JSON) lives in pure functions so it can be unit-tested without Docker.

## 6. Configuration (VS Code settings)

| Setting | Default | Purpose |
|---|---|---|
| `homelab.runner.unitName` | `""` | systemd unit for the Actions runner. Empty = runner panel shows "not configured". |
| `homelab.runner.installPath` | `""` | Optional. Used for showing the runner's `_diag` logs if no unit is set. |
| `homelab.composeSearchPaths` | `["/home/kofk_root/apps", "/home/kofk_root/opt"]` | Folders scanned for `docker-compose.yml`. |
| `homelab.envFileExtraPaths` | `[]` | Extra `.env` files to show. |
| `homelab.refreshIntervalSec` | `5` | Auto-refresh period for containers. |

## 7. Build order (milestones)

1. **Scaffold:** extension that opens an empty webview from a command. Verify it runs in the Remote-SSH window.
2. **Containers, read-only:** list projects and containers. Refresh works.
3. **Containers, actions:** start, stop, restart, logs, compose up/down with confirmation.
4. **Runner:** confirm the runner's real location and unit name first. Then status, start, stop, restart, logs.
5. **Env files, read-only:** discover and display.
6. **Env files, editing:** form and raw modes, backups, atomic save, recreate prompt.
7. **Polish:** error messages, activity log, settings, README.

Each milestone should be committed separately.

## 8. Open questions for the owner

1. **Runner location:** Where does the runner actually run? `/opt/actions-runner` is not on the server for this user. Which host, and what is the full path?
2. **Runner as a service:** Has it been converted to a systemd service yet? If yes, what is the unit name (`systemctl list-units | grep actions`)?
3. **Sudo for the runner:** `systemctl start/stop` on a system unit needs root. Should the extension use `sudo` (with a passwordless sudoers rule for just those commands), or should the runner be a user service (`systemctl --user`) so no sudo is needed? Recommended: user service, if the runner can run as `kofk_root`.
4. **Standalone containers:** Is `discord-dj-bot-container` (and any others outside compose) intended to be managed here too?
5. **Env editing scope:** Should edits be limited to the `apps/` and `opt/` folders only?

## 9. Testing notes

- Unit-test `.env` parsing and writing, and the docker JSON parsing. Use fixtures copied from real files, with secrets removed.
- Test destructive actions against a throwaway container (for example, start and stop `redis` only when it's safe, or create a test container with `docker run -d --name dash-test alpine sleep 3600`).
- **Do not test runner stop/restart on the production runner** without telling the owner first, because it cancels running jobs.
- Test in the real Remote-SSH window, not only locally.

## 10. Security notes

- The extension inherits the server user's permissions. Anyone who can use the dashboard can do whatever `kofk_root` can do, so keep it to this user.
- Secrets in `.env` files must never be written to logs, the activity log, error text, or git.
- Add `*.bak` files and any `.env` files to `.gitignore` in the new repo. Check that no real `.env` is committed.
- Keep the webview's Content Security Policy strict (no inline scripts, use a nonce).

## 11. Glossary

- **Compose project:** a group of containers started from one `docker-compose.yml`. Docker labels them with `com.docker.compose.project`.
- **Actions runner:** the GitHub program that picks up CI jobs on this server.
- **Remote-SSH:** the VS Code feature that runs the editor UI locally and the extensions on the server.
