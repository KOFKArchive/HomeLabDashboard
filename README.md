# Homelab Dashboard

A VS Code extension that shows the Docker containers on a home server, grouped by compose project, and lets you check and control a GitHub Actions self-hosted runner.

The extension runs on the server itself (`extensionKind: workspace`), so it talks to the local Docker daemon and systemd directly. It doesn't use SSH and doesn't open any ports.

## Install from the Marketplace

Extension ID: `KOFK.homelab-dashboard`

- Search for **Homelab Dashboard** in the VS Code Extensions view, or open the [Marketplace listing](https://marketplace.visualstudio.com/items?itemName=KOFK.homelab-dashboard).
- Or run `code --install-extension KOFK.homelab-dashboard`.

Install it on the server you want to monitor. Over Remote-SSH it runs on that server, so it reads that server's Docker and systemd.

## Features

- **Containers:** one sortable table of every container, with project, image, state, health, uptime and ports.
- **Runner:** shows the state of a GitHub Actions runner that runs as a systemd service. You can start, stop and restart it, and read its last 50 log lines. Stop and restart ask for confirmation, and warn if a job is running.

## Requirements

- Docker, with `docker` on the PATH of the user running VS Code Server.
- For the Runner view: Linux with systemd, and a runner installed as a service (for example with the runner's own `svc.sh install`). To control it without a password, grant that user permission to manage runner units with a polkit rule. Without the rule, start, stop and restart fail with "Access denied", and status and logs still work.

## Settings

| Setting | Default | Purpose |
|---|---|---|
| `homelab.runner.unitName` | `""` | systemd unit of the runner, for example `actions.runner.<owner>.<name>.service`. Leave empty to detect it automatically. |

## Install on a server

1. Build a package on your own machine: `npm run package`. This creates `homelab-dashboard-<version>.vsix`.
2. Copy the `.vsix` to the server and install it from a terminal there: `code --install-extension homelab-dashboard-<version>.vsix`. You can also use **Extensions → … → Install from VSIX** while connected to the server.
3. Reload the window, then run **Homelab: Open Dashboard** from the Command Palette, or click the Homelab icon in the activity bar.

## Development

```bash
npm install
npm run compile   # builds the extension and the webview
npm test          # runs the unit tests
npm run package   # builds homelab-dashboard-<version>.vsix for generating a .vsix based on the repo
```

To try changes, open this folder in VS Code and press F5 (the "Run Homelab Dashboard" launch configuration). While you work, run `npm run watch` for extension code and `npm run watch:webview` for webview code.

The webview source is in `webview/`, and it's bundled into `media/dashboard.js`. Don't edit `media/dashboard.js` by hand.
