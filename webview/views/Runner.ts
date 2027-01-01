import { el } from "../components/dom";
import { state } from "../state";
import type { RunnerAction, RunnerStatus } from "../types";
import type { View, ViewContext } from "../views";

function actionButton(
    label: string,
    action: RunnerAction,
    disabled: boolean,
    ctx: ViewContext,
): HTMLButtonElement {
    const button = el("button", "", label);
    button.type = "button";
    button.disabled = disabled;
    button.addEventListener("click", () =>
        ctx.send({ type: "runnerAction", action }),
    );
    return button;
}

function renderStatus(status: RunnerStatus, ctx: ViewContext): void {
    const card = el("div", "runner-card");

    const header = el("div", "runner-header");
    header.appendChild(el("span", "mono", status.unit ?? ""));
    const label = status.subState
        ? `${status.activeState} (${status.subState})`
        : status.activeState;
    header.appendChild(el("span", `badge runner-${status.activeState}`, label));
    card.appendChild(header);

    card.appendChild(el("div", "", `Started: ${status.since || "unknown"}`));
    card.appendChild(
        status.busy
            ? el("div", "warn", "A job is running on this runner.")
            : el("div", "", "No job is running."),
    );

    const isActive = status.activeState === "active";
    const actions = el("div", "actions");
    actions.appendChild(actionButton("Start", "start", isActive, ctx));
    actions.appendChild(actionButton("Stop", "stop", !isActive, ctx));
    actions.appendChild(actionButton("Restart", "restart", !isActive, ctx));
    card.appendChild(actions);

    ctx.content.appendChild(card);
}

function renderMessage(ctx: ViewContext): void {
    const message = state.runnerMessage;
    if (!message) {
        return;
    }
    ctx.content.appendChild(
        el(
            "div",
            message.isError ? "runner-message error" : "runner-message",
            message.text,
        ),
    );
}

function renderLogs(ctx: ViewContext): void {
    const section = el("div", "logs");
    const header = el("div", "logs-header");
    header.appendChild(el("h2", "", "Last 50 log lines"));
    const order = el(
        "button",
        "",
        state.logsNewestFirst ? "Sort: newest first" : "Sort: oldest first",
    );
    order.type = "button";
    order.addEventListener("click", () => {
        state.logsNewestFirst = !state.logsNewestFirst;
        ctx.redraw();
    });
    header.appendChild(order);
    const refresh = el("button", "", "Refresh logs");
    refresh.type = "button";
    refresh.addEventListener("click", () => ctx.send({ type: "runnerLogs" }));
    header.appendChild(refresh);
    section.appendChild(header);

    const ordered = state.logsNewestFirst
        ? state.runnerLogs.trimEnd().split("\n").reverse().join("\n")
        : state.runnerLogs;
    const logs = el("pre", "logs-text", ordered || "No logs loaded yet.");
    section.appendChild(logs);
    ctx.content.appendChild(section);
}

function render(ctx: ViewContext): void {
    ctx.content.textContent = "";
    const status = state.runner;
    if (!status) {
        ctx.content.appendChild(el("div", "empty", "Checking the runner..."));
        return;
    }
    if (!status.found) {
        const text =
            status.error ??
            "No GitHub Actions runner service found. Set homelab.runner.unitName in settings if it has a different name.";
        ctx.content.appendChild(el("div", "runner-message error", text));
        return;
    }

    renderStatus(status, ctx);
    renderMessage(ctx);
    renderLogs(ctx);
}

export const RunnerView: View = {
    title: "Runner",
    render,
    onShow(ctx) {
        ctx.send({ type: "runnerLogs" });
    },
};
