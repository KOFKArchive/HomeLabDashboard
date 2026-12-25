import * as fs from "fs";
import * as vscode from "vscode";
import { listContainers, ProjectGroup } from "./docker";
import {
    findRunnerUnit,
    getRunnerLogs,
    getRunnerStatus,
    isRunnerBusy,
    RUNNER_ACTIONS,
    runRunnerAction,
} from "./runner";
import type { RunnerAction, RunnerStatus, WebviewMessage } from "./protocol";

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
    panel.iconPath = vscode.Uri.joinPath(extensionUri, "media", "icon.png");
    panel.webview.html = buildHtml(panel.webview, extensionUri);

    const stop = attachDashboard(panel.webview);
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
            void vscode.commands.executeCommand(
                "workbench.action.closeSidebar",
            );
        };

        view.onDidChangeVisibility(openAndCloseSidebar);
        openAndCloseSidebar();
    }
}

function runnerSetting(): string {
    return vscode.workspace
        .getConfiguration("homelab.runner")
        .get<string>("unitName", "")
        .trim();
}

function errorText(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
}

/**
 * Sends container and runner data to the webview now and every REFRESH_MS,
 * and handles requests from the webview. Returns a function that stops it.
 */
function attachDashboard(webview: vscode.Webview): () => void {
    let inFlight = false;

    const refresh = async (): Promise<void> => {
        // Skip this tick if the previous check is still running.
        if (inFlight) {
            return;
        }
        inFlight = true;
        try {
            const [containers, runner] = await Promise.allSettled([
                listContainers(),
                getRunnerStatus(runnerSetting()),
            ]);

            if (containers.status === "fulfilled") {
                const groups: ProjectGroup[] = containers.value;
                void webview.postMessage({
                    type: "containers",
                    groups,
                    fetchedAt: new Date().toISOString(),
                });
            } else {
                void webview.postMessage({
                    type: "containersError",
                    message: errorText(containers.reason),
                });
            }

            const status: RunnerStatus =
                runner.status === "fulfilled"
                    ? runner.value
                    : {
                          found: false,
                          unit: null,
                          activeState: "unknown",
                          subState: "",
                          since: "",
                          busy: false,
                          error: errorText(runner.reason),
                      };
            void webview.postMessage({ type: "runner", status });
        } finally {
            inFlight = false;
        }
    };

    const messageSub = webview.onDidReceiveMessage((msg: WebviewMessage) => {
        switch (msg.type) {
            case "refresh":
                void refresh();
                break;
            case "runnerAction":
                void handleRunnerAction(webview, msg.action, refresh);
                break;
            case "runnerLogs":
                void handleRunnerLogs(webview);
                break;
        }
    });

    const timer = setInterval(() => void refresh(), REFRESH_MS);
    void refresh();

    return () => {
        clearInterval(timer);
        messageSub.dispose();
    };
}

function postRunnerMessage(
    webview: vscode.Webview,
    text: string,
    isError: boolean,
): void {
    void webview.postMessage({ type: "runnerMessage", text, isError });
}

async function handleRunnerAction(
    webview: vscode.Webview,
    action: RunnerAction,
    refresh: () => Promise<void>,
): Promise<void> {
    // Only accept the actions we know about, whatever the webview sent.
    if (!RUNNER_ACTIONS.includes(action)) {
        return;
    }

    try {
        const unit = await findRunnerUnit(runnerSetting());
        if (!unit) {
            postRunnerMessage(webview, "No runner service found.", true);
            return;
        }

        if (action !== "start") {
            const busy = await isRunnerBusy();
            const label = action === "stop" ? "Stop" : "Restart";
            const warning = busy
                ? "\n\nA job is running on this runner. It will be cancelled."
                : "";
            const choice = await vscode.window.showWarningMessage(
                `${label} ${unit}?${warning}`,
                { modal: true },
                label,
            );
            if (choice !== label) {
                return;
            }
        }

        await runRunnerAction(unit, action);
        postRunnerMessage(webview, `${action} succeeded.`, false);
    } catch (err) {
        postRunnerMessage(webview, `${action} failed: ${errorText(err)}`, true);
    }
    await refresh();
}

async function handleRunnerLogs(webview: vscode.Webview): Promise<void> {
    try {
        const unit = await findRunnerUnit(runnerSetting());
        if (!unit) {
            postRunnerMessage(webview, "No runner service found.", true);
            return;
        }
        const text = await getRunnerLogs(unit);
        void webview.postMessage({ type: "runnerLogs", text });
    } catch (err) {
        postRunnerMessage(
            webview,
            `Could not read logs: ${errorText(err)}`,
            true,
        );
    }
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
