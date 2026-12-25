import * as vscode from "vscode";
import { listContainers, ProjectGroup } from "./docker";

const REFRESH_MS = 5_000;

let currentPanel: vscode.WebviewPanel | undefined;

export function openDashboard(): void {
  if (currentPanel) {
    currentPanel.reveal(vscode.ViewColumn.Active);
    return;
  }

  const panel = vscode.window.createWebviewPanel(
    "homelabDashboard",
    "Homelab Dashboard",
    vscode.ViewColumn.Active,
    { enableScripts: true, retainContextWhenHidden: true }
  );
  currentPanel = panel;
  panel.webview.html = buildHtml(panel.webview);

  let inFlight = false;
  const refresh = async (): Promise<void> => {
    // Skip this tick if the previous Docker call is still running.
    if (inFlight) {
      return;
    }
    inFlight = true;
    try {
      const groups: ProjectGroup[] = await listContainers();
      void panel.webview.postMessage({
        type: "data",
        groups,
        fetchedAt: new Date().toISOString(),
      });
    } catch (err) {
      void panel.webview.postMessage({
        type: "error",
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      inFlight = false;
    }
  };

  const messageSub = panel.webview.onDidReceiveMessage((msg: unknown) => {
    if (isMessage(msg) && msg.type === "refresh") {
      void refresh();
    }
  });

  const timer = setInterval(() => void refresh(), REFRESH_MS);

  panel.onDidDispose(() => {
    clearInterval(timer);
    messageSub.dispose();
    currentPanel = undefined;
  });

  void refresh();
}

function isMessage(value: unknown): value is { type: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { type?: unknown }).type === "string"
  );
}

function buildHtml(webview: vscode.Webview): string {
  const nonce = makeNonce();
  const csp = [
    "default-src 'none'",
    `style-src ${webview.cspSource} 'nonce-${nonce}'`,
    `script-src 'nonce-${nonce}'`,
  ].join("; ");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="${csp}">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Homelab Dashboard</title>
  <style nonce="${nonce}">
    body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); padding: 12px 16px; }
    header { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; }
    h1 { font-size: 1.3em; margin: 0; flex: 1; }
    button { background: var(--vscode-button-background); color: var(--vscode-button-foreground); border: none; padding: 4px 12px; cursor: pointer; }
    button:hover { background: var(--vscode-button-hoverBackground); }
    #updated { opacity: 0.7; font-size: 0.9em; }
    #error { display: none; padding: 8px 10px; margin-bottom: 12px; border-left: 3px solid var(--vscode-errorForeground); background: var(--vscode-inputValidation-errorBackground); white-space: pre-wrap; font-family: var(--vscode-editor-font-family); }
    h2 { font-size: 1.05em; margin: 18px 0 6px; }
    h2 span { opacity: 0.6; font-weight: normal; font-size: 0.9em; margin-left: 6px; }
    table { border-collapse: collapse; width: 100%; }
    th, td { text-align: left; padding: 4px 8px; border-bottom: 1px solid var(--vscode-panel-border); vertical-align: top; }
    th { opacity: 0.7; font-weight: normal; }
    td.mono, .mono { font-family: var(--vscode-editor-font-family); font-size: 0.92em; word-break: break-all; }
    .badge { display: inline-block; padding: 1px 8px; border-radius: 10px; font-size: 0.85em; background: var(--vscode-badge-background); color: var(--vscode-badge-foreground); }
    .state-running { background: #2e7d32; color: #fff; }
    .state-restarting, .state-paused, .state-created { background: #b26a00; color: #fff; }
    .state-exited, .state-dead { background: #616161; color: #fff; }
    .health-unhealthy { color: var(--vscode-errorForeground); }
    .health-healthy { color: var(--vscode-testing-iconPassed); }
    .empty { opacity: 0.7; margin-top: 24px; }
  </style>
</head>
<body>
  <header>
    <h1>Containers</h1>
    <span id="updated"></span>
    <button id="refresh">Refresh</button>
  </header>
  <div id="error"></div>
  <div id="content"></div>
  <script nonce="${nonce}">
    (function () {
      const vscode = acquireVsCodeApi();
      const content = document.getElementById("content");
      const errorBox = document.getElementById("error");
      const updated = document.getElementById("updated");

      document.getElementById("refresh").addEventListener("click", function () {
        vscode.postMessage({ type: "refresh" });
      });

      function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) { node.className = className; }
        if (text !== undefined) { node.textContent = text; }
        return node;
      }

      function stateBadge(state) {
        return el("span", "badge state-" + (state || "unknown"), state || "unknown");
      }

      function healthCell(c) {
        if (c.health === "none") { return el("span", "", c.status); }
        return el("span", "health-" + c.health, c.health + " (" + c.status + ")");
      }

      function render(groups) {
        content.textContent = "";
        if (!groups.length) {
          content.appendChild(el("div", "empty", "No containers found."));
          return;
        }
        for (const group of groups) {
          const title = group.project === null ? "Standalone" : group.project;
          const heading = el("h2", "", title);
          heading.appendChild(el("span", "", group.containers.length + " container(s)"));
          content.appendChild(heading);

          const table = el("table");
          const head = el("tr");
          ["Name", "Image", "State", "Health / status", "Uptime", "Ports"].forEach(function (label) {
            head.appendChild(el("th", "", label));
          });
          table.appendChild(head);

          for (const c of group.containers) {
            const row = el("tr");
            row.appendChild(el("td", "mono", c.name));
            row.appendChild(el("td", "mono", c.image));
            const stateTd = el("td");
            stateTd.appendChild(stateBadge(c.state));
            row.appendChild(stateTd);
            const healthTd = el("td");
            healthTd.appendChild(healthCell(c));
            row.appendChild(healthTd);
            row.appendChild(el("td", "", c.uptime));
            row.appendChild(el("td", "mono", c.ports));
            table.appendChild(row);
          }
          content.appendChild(table);
        }
      }

      window.addEventListener("message", function (event) {
        const msg = event.data;
        if (msg.type === "data") {
          errorBox.style.display = "none";
          errorBox.textContent = "";
          render(msg.groups);
          updated.textContent = "Updated " + new Date(msg.fetchedAt).toLocaleTimeString();
        } else if (msg.type === "error") {
          errorBox.textContent = "Could not read containers:\\n" + msg.message;
          errorBox.style.display = "block";
        }
      });
    })();
  </script>
</body>
</html>`;
}

function makeNonce(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let nonce = "";
  for (let i = 0; i < 32; i++) {
    nonce += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return nonce;
}
