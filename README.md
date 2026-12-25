# Homelab Dashboard

A VS Code extension that shows the Docker containers on the home server, grouped by compose project. Read-only for now.

It runs on the server itself (`extensionKind: workspace`), so it talks to the local Docker daemon directly. No SSH code and no open ports.

## Setup

```bash
npm install
npm run compile
npm test
```

## Run it on the server

1. Build a package on your PC: `npx @vscode/vsce package` (creates `homelab-dashboard-0.1.0.vsix`).
2. Copy the `.vsix` to the server and install it from the Remote-SSH window:
   `code --install-extension homelab-dashboard-0.1.0.vsix`
   (or use **Extensions → … → Install from VSIX** while connected to the server).
3. Open the Command Palette and run **Homelab: Open Dashboard**.

For development, open this folder in VS Code, press F5, and pick a Remote-SSH target from the dev host.

## Requirements

- `docker` on the PATH of the user running VS Code Server (`kofk_root` on the server).
- The dashboard refreshes every 5 seconds and has a manual Refresh button.
