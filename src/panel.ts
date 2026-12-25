import * as fs from "fs";
import * as vscode from "vscode";
import { listContainers, ProjectGroup } from "./docker";

const REFRESH_MS = 5_000;

export const VIEW_ID = "homelab.containers";

let currentPanel: vscode.WebviewPanel | undefined;

/** Shows the dashboard as a tab in the editor area. */
export function openDashboard(extensionUri: vscode.Uri): void {
    if (currentPanel) {
        currentPanel.reveal(vscode.ViewColumn.Active);
        return;
    }

    const panel = vscode.window.createWebviewPanel(
        "homelabDashboard",
        "Homelab Dashboard",
        vscode.ViewColumn.Active,
        {
            enableScripts: true,
            retainContextWhenHidden: true,
            localResourceRoots: [vscode.Uri.joinPath(extensionUri, "media")],
        },
    );
    currentPanel = panel;
    panel.webview.html = buildHtml(panel.webview, extensionUri);

    const stop = attachRefresh(panel.webview);
    panel.onDidDispose(() => {
        stop();
        currentPanel = undefined;
    });
}

/**
 * Backs the activity bar icon. VS Code always opens a sidebar for an icon,
 * so this opens the editor tab and then closes the empty sidebar again.
 */
export class ContainersViewProvider implements vscode.WebviewViewProvider {
    constructor(private readonly extensionUri: vscode.Uri) {}

    resolveWebviewView(view: vscode.WebviewView): void {
        view.webview.options = { enableScripts: false };
        view.webview.html = "<!DOCTYPE html><html><body></body></html>";

        // VS Code only calls resolveWebviewView once per sidebar view, so opening
        // from here alone misses later clicks. Open whenever the view becomes visible.
        const openAndCloseSidebar = (): void => {
            if (!view.visible) {
                return;
            }
            openDashboard(this.extensionUri);
            void vscode.commands.executeCommand("workbench.action.closeSidebar");
        };

        view.onDidChangeVisibility(openAndCloseSidebar);
        openAndCloseSidebar();
    }
}

/**
 * Sends container data to the webview now and every REFRESH_MS,
 * and refreshes when the webview asks. Returns a function that stops it.
 */
function attachRefresh(webview: vscode.Webview): () => void {
    let inFlight = false;
    const refresh = async (): Promise<void> => {
        // Skip this tick if the previous Docker call is still running.
        if (inFlight) {
            return;
        }
        inFlight = true;
        try {
            const groups: ProjectGroup[] = await listContainers();
            void webview.postMessage({
                type: "data",
                groups,
                fetchedAt: new Date().toISOString(),
            });
        } catch (err) {
            void webview.postMessage({
                type: "error",
                message: err instanceof Error ? err.message : String(err),
            });
        } finally {
            inFlight = false;
        }
    };

    const messageSub = webview.onDidReceiveMessage((msg: unknown) => {
        if (isMessage(msg) && msg.type === "refresh") {
            void refresh();
        }
    });

    const timer = setInterval(() => void refresh(), REFRESH_MS);
    void refresh();

    return () => {
        clearInterval(timer);
        messageSub.dispose();
    };
}

function isMessage(value: unknown): value is { type: string } {
    return (
        typeof value === "object" &&
        value !== null &&
        typeof (value as { type?: unknown }).type === "string"
    );
}

/**
 * Loads media/dashboard.html and fills in the URIs of its CSS and JS.
 * The page uses external files only, so the CSP needs just the webview's own source.
 */
function buildHtml(webview: vscode.Webview, extensionUri: vscode.Uri): string {
    const mediaUri = vscode.Uri.joinPath(extensionUri, "media");
    const template = fs.readFileSync(
        vscode.Uri.joinPath(mediaUri, "dashboard.html").fsPath,
        "utf8",
    );
    const styleUri = webview.asWebviewUri(
        vscode.Uri.joinPath(mediaUri, "dashboard.css"),
    );
    const scriptUri = webview.asWebviewUri(
        vscode.Uri.joinPath(mediaUri, "dashboard.js"),
    );

    return template
        .replaceAll("{{cspSource}}", webview.cspSource)
        .replaceAll("{{styleUri}}", styleUri.toString())
        .replaceAll("{{scriptUri}}", scriptUri.toString());
}
