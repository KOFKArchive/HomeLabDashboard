// Entry point for the webview. The build bundles this file and everything it imports.
// It never talks to Docker itself; it only renders data sent by the extension.
import { byId } from "./components/dom";
import { state } from "./state";
import { views } from "./views";
import type { HostMessage } from "./types";

const vscode = acquireVsCodeApi();

const content = byId<HTMLElement>("content");
const errorBox = byId<HTMLElement>("error");
const updated = byId<HTMLElement>("updated");
const viewTitle = byId<HTMLElement>("view-title");
const navButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>(".nav-item"),
);

function redraw(): void {
    if (state.lastGroups === null) {
        return;
    }
    views[state.currentView].render(state.lastGroups, { content, redraw });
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
}

byId<HTMLButtonElement>("refresh").addEventListener("click", () => {
    vscode.postMessage({ type: "refresh" });
});

for (const button of navButtons) {
    button.addEventListener("click", () => showView(button.dataset.view ?? ""));
}

window.addEventListener("message", (event: MessageEvent<HostMessage>) => {
    const msg = event.data;
    if (msg.type === "data") {
        errorBox.style.display = "none";
        errorBox.textContent = "";
        state.lastGroups = msg.groups;
        redraw();
        updated.textContent =
            "Updated " + new Date(msg.fetchedAt).toLocaleTimeString();
    } else {
        errorBox.textContent = "Could not read containers:\n" + msg.message;
        errorBox.style.display = "block";
    }
});
