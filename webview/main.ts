// Entry point for the webview. The build bundles this file and everything it imports.
// It never talks to Docker or systemd itself; it only renders data sent by the extension.
import { byId } from "./components/dom";
import { state } from "./state";
import { views } from "./views";
import type { HostMessage, WebviewMessage } from "./types";

const vscode = acquireVsCodeApi();

const content = byId<HTMLElement>("content");
const errorBox = byId<HTMLElement>("error");
const updated = byId<HTMLElement>("updated");
const viewTitle = byId<HTMLElement>("view-title");
const navButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>(".nav-item"),
);

const send = (msg: WebviewMessage): void => vscode.postMessage(msg);

function redraw(): void {
    views[state.currentView].render({ content, redraw, send });
}

function showView(name: string): void {
    const view = views[name];
    if (!view) {
        return;
    }
    state.currentView = name;
    for (const button of navButtons) {
        button.classList.toggle("active", button.dataset.view === name);
    }
    viewTitle.textContent = view.title;
    redraw();
    view.onShow?.({ content, redraw, send });
}

byId<HTMLButtonElement>("refresh").addEventListener("click", () => {
    send({ type: "refresh" });
});

for (const button of navButtons) {
    button.addEventListener("click", () => showView(button.dataset.view ?? ""));
}

window.addEventListener("message", (event: MessageEvent<HostMessage>) => {
    const msg = event.data;
    switch (msg.type) {
        case "containers":
            errorBox.style.display = "none";
            errorBox.textContent = "";
            state.containers = msg.groups;
            updated.textContent =
                "Updated " + new Date(msg.fetchedAt).toLocaleTimeString();
            break;
        case "containersError":
            errorBox.textContent = "Could not read containers:\n" + msg.message;
            errorBox.style.display = "block";
            break;
        case "runner":
            state.runner = msg.status;
            break;
        case "runnerLogs":
            state.runnerLogs = msg.text;
            break;
        case "runnerMessage":
            state.runnerMessage = { text: msg.text, isError: msg.isError };
            break;
    }
    redraw();
});
